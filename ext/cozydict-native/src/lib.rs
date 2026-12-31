use nsh_core::prelude::*;

mod cli_install;
mod dictionary;
mod kanti;
mod selection;
mod speech;

#[native_module("cozydict-native")]
fn native(registry: &mut Registry) {
    registry.assets(assets!()).module::<Dictionary>().module::<Speech>().module::<DockIcon>().module::<Selection>().module::<DesktopSupport>().module::<UpdatePreferences>().module::<CommandLine>().module::<Fonts>();
}

/// Enumerates installed font families using nsh-fonts without its older NSH binding.
#[module]
pub struct Fonts;

#[module]
impl Fonts {
    /// Reports whether the platform supports installed font enumeration.
    pub fn available() -> bool { nsh_fonts::available() }

    /// Lists installed font family names.
    pub fn families() -> Vec<String> { nsh_fonts::families() }
}

/// Installs the command bundled with this desktop app for the current user.
#[module]
pub struct CommandLine;

#[module]
impl CommandLine {
    /// Installs the command and returns its path; refuses unrelated existing files.
    pub async fn install(asset: String, sys: System) -> Result<String, String> {
        if asset != "asset:/assets/cozydict-cli.bin" { return Err("Invalid bundled command".into()); }
        let base = sys.asset_base.ok_or("Bundled assets are unavailable")?;
        let source = base.file("assets/cozydict-cli.bin").ok_or("Bundled command is unavailable")?;
        let data = sys.data_dir.ok_or("Application data directory unavailable")?;
        blocking(move || cli_install::install(source, data)).await.map_err(|e| e.to_string())?
    }
}

/// The preferences shared with NSH's built-in update prompt.
#[module]
pub struct UpdatePreferences;

#[module]
impl UpdatePreferences {
    /// Reads the existing prompt's choices, or its defaults on first use.
    pub async fn load(sys: System) -> Result<String, String> {
        let dir = sys.data_dir.ok_or("Application data directory unavailable")?;
        blocking(move || {
            let path = dir.join("updates").join("prompt.json");
            match std::fs::read_to_string(path) {
                Ok(value) => {
                    let parsed: serde_json::Value = serde_json::from_str(&value).map_err(|e| e.to_string())?;
                    if !parsed.is_object() { return Err("Invalid update preferences".into()); }
                    Ok(value)
                },
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok("{}".into()),
                Err(e) => Err(e.to_string()),
            }
        }).await.map_err(|e| e.to_string())?
    }

    /// Stores the same choices the built-in prompt understands.
    pub async fn save(value: String, sys: System) -> Result<(), String> {
        let dir = sys.data_dir.ok_or("Application data directory unavailable")?;
        blocking(move || {
            let parsed: serde_json::Value = serde_json::from_str(&value).map_err(|e| e.to_string())?;
            if !parsed.is_object() { return Err("Invalid update preferences".into()); }
            let dir = dir.join("updates");
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            std::fs::write(dir.join("prompt.json"), value).map_err(|e| e.to_string())
        }).await.map_err(|e| e.to_string())?
    }
}

#[cfg(test)]
mod update_preferences_tests {
    use super::*;

    #[test]
    fn reads_and_writes_nsh_prompt_preferences() {
        let dir = std::env::temp_dir().join(format!("cozydict-update-test-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("updates")).unwrap();
        let path = dir.join("updates").join("prompt.json");
        let original = r#"{"skipped":"1.4.0","automatic":true}"#;
        std::fs::write(&path, original).unwrap();
        let mut sys = System::default();
        sys.data_dir = Some(dir.clone());
        let runtime = tokio::runtime::Builder::new_current_thread().build().unwrap();
        runtime.block_on(async {
            assert_eq!(UpdatePreferences::load(sys.clone()).await.unwrap(), original);
            let next = r#"{"skipped":"1.4.0","automatic":false}"#;
            UpdatePreferences::save(next.into(), sys.clone()).await.unwrap();
            assert_eq!(UpdatePreferences::load(sys).await.unwrap(), next);
        });
        std::fs::remove_dir_all(dir).unwrap();
    }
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

    /// Reports whether this machine runs Omarchy.
    pub async fn omarchy_available() -> Result<bool, String> {
        blocking(|| {
            #[cfg(target_os = "linux")]
            {
                let installed = |path: &std::path::Path| path.join("themes").is_dir() || path.join("bin").is_dir();
                if let Some(path) = std::env::var_os("OMARCHY_PATH") {
                    if installed(std::path::Path::new(&path)) {
                        return true;
                    }
                }
                if let Some(home) = std::env::var_os("HOME") {
                    if installed(&std::path::Path::new(&home).join(".local/share/omarchy")) {
                        return true;
                    }
                }
                installed(std::path::Path::new("/usr/share/omarchy"))
            }
            #[cfg(not(target_os = "linux"))]
            { false }
        }).await.map_err(|error| error.to_string())
    }

    /// Makes the app's windows translucent on Hyprland while the Omarchy appearance is active.
    pub async fn set_omarchy_translucent(enabled: bool) -> Result<(), String> {
        blocking(move || {
            #[cfg(target_os = "linux")]
            { selection::linux::set_app_opacity(enabled); }
            #[cfg(not(target_os = "linux"))]
            { let _ = enabled; }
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
    /// Returns whether the desktop can report selected text to Cozydict.
    pub fn trusted() -> bool { selection::trusted() }

    /// Asks macOS to show its accessibility permission prompt.
    pub fn request_permission() -> bool { selection::request() }

    /// Reads an eligible selection only while its required modifier is held.
    pub async fn read(modifier: String) -> Result<Option<String>, String> {
        blocking(move || selection::read(&modifier)).await.map_err(|error| error.to_string())
    }

    /// Watches for a pointer press outside the panel's screen bounds.
    pub async fn watch_outside_press(x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
        #[cfg(target_os = "linux")]
        run_on_main_thread(|| unsafe { selection::linux::install_transparent_css() })
            .await.map_err(|error| error.to_string())?;
        #[cfg(target_os = "macos")]
        if !run_on_main_thread(move || unsafe { cozy_selection_watch(x, y, width, height) })
            .await.map_err(|error| error.to_string())? {
            return Err("Unable to start pointer monitor".into());
        }
        #[cfg(target_os = "windows")]
        selection::windows::watch(x, y, width, height)?;
        #[cfg(target_os = "linux")]
        selection::linux::watch(x, y, width, height)?;
        #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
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
        #[cfg(target_os = "linux")]
        { return Ok(selection::linux::take_outside_press()); }
        #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
        Ok(false)
    }

    /// Stops watching pointer presses.
    pub async fn stop_outside_press() -> Result<(), String> {
        #[cfg(target_os = "macos")]
        run_on_main_thread(|| unsafe { cozy_selection_stop_watch() })
            .await.map_err(|error| error.to_string())?;
        #[cfg(target_os = "windows")]
        selection::windows::stop_watch();
        #[cfg(target_os = "linux")]
        selection::linux::stop_watch();
        Ok(())
    }

    /// Places the selection panel at `(x, y)` where the Linux desktop allows it.
    pub async fn place_panel(x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
        blocking(move || selection::place_panel(x, y, width, height))
            .await.map_err(|error| error.to_string())?
    }

    /// Records the current primary selection so enabling lookup on Linux does not open a stale panel.
    pub async fn prime() -> Result<(), String> {
        blocking(selection::prime).await.map_err(|error| error.to_string())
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

    /// Synthesizes an example sentence offline as 24 kHz mono WAV audio.
    pub async fn synthesize_example(text: String) -> Result<Vec<u8>, String> {
        blocking(move || kanti::synthesize(&text))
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
