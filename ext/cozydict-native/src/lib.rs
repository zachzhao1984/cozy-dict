use nsh_core::prelude::*;

mod dictionary;
mod selection;
mod speech;

#[native_module("cozydict-native")]
fn native(registry: &mut Registry) {
    registry.module::<Dictionary>().module::<Speech>().module::<DockIcon>().module::<Selection>().module::<DesktopSupport>();
}

/// Desktop integration capabilities of the current session.
#[module]
pub struct DesktopSupport;

#[module]
impl DesktopSupport {
    /// Reports whether the Linux desktop has a StatusNotifier watcher.
    pub async fn tray_available() -> Result<bool, String> {
        blocking(|| {
            #[cfg(target_os = "linux")]
            {
                std::process::Command::new("gdbus")
                    .args(["call", "--session", "--dest", "org.freedesktop.DBus", "--object-path", "/org/freedesktop/DBus", "--method", "org.freedesktop.DBus.NameHasOwner", "--timeout", "2", "org.kde.StatusNotifierWatcher"])
                    .output()
                    .map(|output| output.status.success() && output.stdout.starts_with(b"(true,)"))
                    .unwrap_or(false)
            }
            #[cfg(not(target_os = "linux"))]
            { false }
        }).await.map_err(|error| error.to_string())
    }
}

/// Read-only queries against the bundled dictionary.
#[module]
pub struct Dictionary;

#[module]
impl Dictionary {
    /// Returns at most ten matching lookup keys as a JSON array.
    pub async fn search(query: String) -> Result<String, String> {
        blocking(move || dictionary::search(&query))
            .await
            .map_err(|error| error.to_string())?
    }

    /// Returns every exact match, including alternate layers, as a JSON array.
    pub async fn lookup(query: String) -> Result<String, String> {
        blocking(move || dictionary::lookup(&query))
            .await
            .map_err(|error| error.to_string())?
    }

    /// Returns up to thirty English headwords matching a Chinese definition as JSON.
    pub async fn reverse_lookup(query: String) -> Result<String, String> {
        blocking(move || dictionary::reverse_lookup(&query))
            .await
            .map_err(|error| error.to_string())?
    }
}

/// Reads selected text from supported desktop apps without the clipboard.
#[module]
pub struct Selection;

#[module]
impl Selection {
    /// Returns whether macOS has granted accessibility access.
    pub fn trusted() -> bool { selection::trusted() }

    /// Asks macOS to show its accessibility permission prompt.
    pub fn request_permission() -> bool { selection::request() }

    /// Reads an eligible selection only while its required modifier is held.
    pub async fn read(modifier: String) -> Result<Option<String>, String> {
        blocking(move || selection::read(&modifier)).await.map_err(|error| error.to_string())
    }

    /// Watches for a pointer press outside the panel's screen bounds.
    pub async fn watch_outside_press(x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
        #[cfg(target_os = "macos")]
        if !run_on_main_thread(move || unsafe { cozy_selection_watch(x, y, width, height) })
            .await.map_err(|error| error.to_string())? {
            return Err("Unable to start pointer monitor".into());
        }
        #[cfg(target_os = "windows")]
        selection::windows::watch(x, y, width, height)?;
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        let _ = (x, y, width, height);
        Ok(())
    }

    /// Consumes whether a pointer press occurred outside the watched bounds.
    pub async fn take_outside_press() -> Result<bool, String> {
        #[cfg(target_os = "macos")]
        { return run_on_main_thread(|| unsafe { cozy_selection_take_outside_press() })
            .await.map_err(|error| error.to_string()); }
        #[cfg(target_os = "windows")]
        { return Ok(selection::windows::take_outside_press()); }
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        Ok(false)
    }

    /// Stops watching pointer presses.
    pub async fn stop_outside_press() -> Result<(), String> {
        #[cfg(target_os = "macos")]
        run_on_main_thread(|| unsafe { cozy_selection_stop_watch() })
            .await.map_err(|error| error.to_string())?;
        #[cfg(target_os = "windows")]
        selection::windows::stop_watch();
        Ok(())
    }
}

#[cfg(target_os = "macos")]
unsafe extern "C" {
    fn cozy_selection_watch(x: f64, y: f64, width: f64, height: f64) -> bool;
    fn cozy_selection_take_outside_press() -> bool;
    fn cozy_selection_stop_watch();
}

/// Updates the running application's Dock icon on macOS.
#[module]
pub struct DockIcon;

#[module]
impl DockIcon {
    /// Applies a bundled icon to the running application on macOS.
    pub async fn set(name: String) -> Result<(), String> {
        #[cfg(target_os = "macos")]
        {
            let bytes: &'static [u8] = match name.as_str() {
                "cozydict" => include_bytes!("../../../assets/icons/cozydict.png"),
                "orange" => include_bytes!("../../../assets/app-icon.png"),
                "gray" => include_bytes!("../../../assets/icons/gray.png"),
                "siamese" => include_bytes!("../../../assets/icons/siamese.png"),
                "white" => include_bytes!("../../../assets/icons/white.png"),
                _ => return Err("Unknown Dock icon".into()),
            };
            run_on_main_thread(move || {
                use objc2::{MainThreadMarker, rc::autoreleasepool};
                use objc2_app_kit::{NSApplication, NSImage};
                use objc2_foundation::NSData;
                use objc2::AnyThread;

                autoreleasepool(|_| {
                    let mtm = MainThreadMarker::new().ok_or("Dock icon must be set on the main thread")?;
                    let data = NSData::with_bytes(bytes);
                    let image = NSImage::initWithData(NSImage::alloc(), &data).ok_or("Unable to decode Dock icon")?;
                    // AppKit requires the main thread, checked above. The application retains the image.
                    unsafe { NSApplication::sharedApplication(mtm).setApplicationIconImage(Some(&image)); }
                    Ok::<(), &str>(())
                })
            }).await.map_err(|error| error.to_string())?.map_err(str::to_owned)
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = name;
            Ok(())
        }
    }
}

/// Pronunciation through the installed desktop speech engine.
#[module]
pub struct Speech;

#[module]
impl Speech {
    /// Synthesizes an English pronunciation as MP3 audio.
    pub async fn synthesize(text: String, accent: String) -> Result<Vec<u8>, String> {
        blocking(move || speech::synthesize_online(&text, &accent))
            .await
            .map_err(|error| error.to_string())?
    }

    /// Plays a word in the selected English accent and resolves after playback.
    pub async fn speak(text: String, accent: String) -> Result<(), String> {
        blocking(move || speech::speak(&text, &accent))
            .await
            .map_err(|error| error.to_string())?
    }
}
