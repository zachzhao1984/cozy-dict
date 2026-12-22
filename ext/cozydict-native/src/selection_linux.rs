//! Reads the Wayland primary selection and places the selection panel on Hyprland.
//! No clipboard history, keystrokes, or events are recorded.
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[link(name = "gtk-4")]
unsafe extern "C" {
    fn gdk_display_get_default() -> *mut std::ffi::c_void;
    fn gtk_css_provider_new() -> *mut std::ffi::c_void;
    fn gtk_css_provider_load_from_string(provider: *mut std::ffi::c_void, css: *const std::ffi::c_char);
    fn gtk_style_context_add_provider_for_display(
        display: *mut std::ffi::c_void,
        provider: *mut std::ffi::c_void,
        priority: u32,
    );
}

/// NSH's theme stylesheet paints every window's root view with the app background, which shows
/// behind the rounded panel card when the window is transparent. A user-priority rule restores
/// transparent backgrounds for windows that ask for them (`transparent: true`).
pub unsafe fn install_transparent_css() {
    static INSTALLED: OnceLock<()> = OnceLock::new();
    INSTALLED.get_or_init(|| {
        let display = unsafe { gdk_display_get_default() };
        if display.is_null() {
            return;
        }
        let provider = unsafe { gtk_css_provider_new() };
        if provider.is_null() {
            return;
        }
        let css = c"window.nsh-transparent, window.nsh-transparent .nsh-light, window.nsh-transparent .nsh-dark { background-color: transparent; background-image: none; }";
        unsafe {
            gtk_css_provider_load_from_string(provider, css.as_ptr());
            gtk_style_context_add_provider_for_display(display, provider, 800);
        }
    });
}

const MAX_CHARS: usize = 128;
const PANEL_WAIT: Duration = Duration::from_millis(700);
/// Kept in sync with the selection panel's title in `src/selection-lookup.tsx`.
const PANEL_TITLE: &str = "Cozydict Selection";

#[derive(Default)]
struct Placement {
    previous_focus: Option<(String, u64)>,
    panel: Option<String>,
}

static PLACEMENT: Mutex<Placement> = Mutex::new(Placement {
    previous_focus: None,
    panel: None,
});

/// Omarchy appearance: the whole app window (main and selection panel) is slightly translucent.
const APP_OPACITY: f64 = 0.9;
const OPACITY_PROPS: [&str; 3] = ["opacity", "opacity_inactive", "opacity_fullscreen"];
static APP_TRANSLUCENT: AtomicBool = AtomicBool::new(false);
/// Windows whose opacity this module lowered, with the property values to restore when turning it off.
static OPACITY_OVERRIDES: Mutex<Vec<(String, Vec<(String, String)>)>> = Mutex::new(Vec::new());

fn window_opacity(address: &str, prop: &str) -> Option<f64> {
    let output = hyprctl(&["getprop", &format!("address:{address}"), prop], Duration::from_millis(500))?;
    let text = String::from_utf8_lossy(&output);
    text.lines().next()?.trim().parse::<f64>().ok()
}

fn set_window_opacity(address: &str, prop: &str, value: &str) -> bool {
    let lua = format!(
        "hl.dsp.window.set_prop({{ prop = \"{prop}\", value = \"{value}\", window = \"address:{address}\" }})"
    );
    dispatch(&lua, &[])
}

/// Lowers one of the app's windows to the app opacity, keeping any more translucent desktop rule intact.
fn apply_app_opacity(address: &str) {
    if !APP_TRANSLUCENT.load(Ordering::Relaxed) {
        return;
    }
    let Ok(mut overrides) = OPACITY_OVERRIDES.lock() else {
        return;
    };
    if overrides.iter().any(|(item, _)| item == address) {
        return;
    }
    let mut saved = Vec::new();
    for prop in OPACITY_PROPS {
        let Some(current) = window_opacity(address, prop) else {
            continue;
        };
        if current <= APP_OPACITY + 0.0001 {
            continue;
        }
        if set_window_opacity(address, prop, &format!("{APP_OPACITY}")) {
            saved.push((prop.to_owned(), format!("{current}")));
        }
    }
    if !saved.is_empty() {
        overrides.push((address.to_owned(), saved));
    }
}

/// Makes the app's windows translucent while Omarchy's appearance is selected, and restores them after.
pub fn set_app_opacity(enabled: bool) {
    let was = APP_TRANSLUCENT.swap(enabled, Ordering::Relaxed);
    if enabled {
        if was {
            return;
        }
        if hyprctl(&["-j", "monitors"], Duration::from_millis(500)).is_none() {
            return;
        }
        let deadline = Instant::now() + Duration::from_millis(2000);
        loop {
            let clients = own_clients();
            if !clients.is_empty() {
                for (address, _, _) in clients {
                    apply_app_opacity(&address);
                }
                break;
            }
            if Instant::now() >= deadline {
                break;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
    } else {
        let overrides: Vec<(String, Vec<(String, String)>)> = {
            let Ok(mut overrides) = OPACITY_OVERRIDES.lock() else {
                return;
            };
            if !was && overrides.is_empty() {
                return;
            }
            overrides.drain(..).collect()
        };
        if overrides.is_empty() || hyprctl(&["-j", "monitors"], Duration::from_millis(500)).is_none() {
            return;
        }
        let clients: Vec<String> = own_clients().into_iter().map(|(address, _, _)| address).collect();
        for (address, saved) in overrides {
            if !clients.iter().any(|client| client == &address) {
                continue;
            }
            for (prop, original) in saved {
                set_window_opacity(&address, &prop, &original);
            }
        }
    }
}

/// The primary selection that was already there when lookup was enabled, so it is not looked up
/// until the user selects something else.
static PRIMED: Mutex<Option<String>> = Mutex::new(None);
/// The last eligible selection and its JSON, so idle polling does not query the compositor each time.
static LAST_READ: Mutex<Option<(String, String)>> = Mutex::new(None);

fn wayland_session() -> bool {
    std::env::var_os("WAYLAND_DISPLAY").is_some() || std::env::var_os("WAYLAND_SOCKET").is_some()
}

pub fn trusted() -> bool {
    static AVAILABLE: OnceLock<bool> = OnceLock::new();
    *AVAILABLE.get_or_init(|| {
        wayland_session()
            && Command::new("wl-paste")
                .arg("--version")
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .map(|status| status.success())
                .unwrap_or(false)
    })
}

pub fn request() -> bool {
    trusted()
}

pub fn prime() {
    let text = read_primary().map(|value| value.trim().to_owned());
    if let Ok(mut primed) = PRIMED.lock() {
        *primed = text;
    }
    if let Ok(mut last) = LAST_READ.lock() {
        *last = None;
    }
}

/// Runs a command with a bounded wait so an unresponsive selection owner cannot stall polling.
fn run(program: &str, args: &[&str], timeout: Duration) -> Option<Vec<u8>> {
    let mut child = Command::new(program)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let started = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                if !status.success() {
                    return None;
                }
                let mut bytes = Vec::new();
                std::io::Read::read_to_end(&mut child.stdout.take()?, &mut bytes).ok()?;
                return Some(bytes);
            }
            Ok(None) if started.elapsed() >= timeout => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(5)),
            Err(_) => return None,
        }
    }
}

fn read_primary() -> Option<String> {
    // Prefer plain text: browsers also offer text/html as the primary selection.
    const ATTEMPTS: &[&[&str]] = &[
        &["--primary", "--no-newline", "--type", "text/plain;charset=utf-8"],
        &["--primary", "--no-newline", "--type", "text/plain"],
    ];
    for args in ATTEMPTS {
        if let Some(bytes) = run("wl-paste", args, Duration::from_millis(400)) {
            if !bytes.is_empty() {
                return Some(String::from_utf8_lossy(&bytes).into_owned());
            }
        }
    }
    None
}

fn hyprctl(args: &[&str], timeout: Duration) -> Option<Vec<u8>> {
    run("hyprctl", args, timeout)
}

/// Runs a dispatcher with Hyprland's Lua syntax and falls back to the legacy syntax.
/// Returns whether the compositor accepted the dispatch.
fn dispatch(lua: &str, legacy: &[&str]) -> bool {
    if let Some(output) = hyprctl(&["dispatch", lua], Duration::from_millis(500)) {
        if String::from_utf8_lossy(&output).trim_start().starts_with("ok") {
            return true;
        }
    }
    if legacy.is_empty() {
        return false;
    }
    let mut args = vec!["dispatch"];
    args.extend_from_slice(legacy);
    hyprctl(&args, Duration::from_millis(500))
        .is_some_and(|output| String::from_utf8_lossy(&output).trim_start().starts_with("ok"))
}

fn cursor_position() -> Option<(f64, f64)> {
    let bytes = hyprctl(&["-j", "cursorpos"], Duration::from_millis(500))?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    Some((value.get("x")?.as_f64()?, value.get("y")?.as_f64()?))
}

fn active_window() -> Option<(u64, String)> {
    let bytes = hyprctl(&["-j", "activewindow"], Duration::from_millis(500))?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    let pid = value.get("pid")?.as_u64()?;
    let address = value.get("address")?.as_str()?.to_owned();
    (pid > 0).then_some((pid, address))
}

fn own_clients() -> Vec<(String, bool, String)> {
    let Some(bytes) = hyprctl(&["-j", "clients"], Duration::from_millis(500)) else {
        return Vec::new();
    };
    let Ok(value) = serde_json::from_slice::<serde_json::Value>(&bytes) else {
        return Vec::new();
    };
    let own_pid = u64::from(std::process::id());
    value
        .as_array()
        .into_iter()
        .flatten()
        .filter(|client| client.get("pid").and_then(serde_json::Value::as_u64) == Some(own_pid))
        .filter_map(|client| {
            let address = client.get("address")?.as_str()?.to_owned();
            let floating = client.get("floating").and_then(serde_json::Value::as_bool).unwrap_or(false);
            let title = client.get("title").and_then(serde_json::Value::as_str).unwrap_or_default().to_owned();
            Some((address, floating, title))
        })
        .collect()
}

pub fn read(modifier: &str) -> Option<String> {
    let _ = modifier;
    if !trusted() {
        return None;
    }
    let Some(raw) = read_primary() else {
        if let Ok(mut primed) = PRIMED.lock() {
            *primed = None;
        }
        if let Ok(mut last) = LAST_READ.lock() {
            *last = None;
        }
        return None;
    };
    let text = raw.trim().to_owned();
    if let Ok(mut primed) = PRIMED.lock() {
        if primed.as_deref() == Some(text.as_str()) {
            return None;
        }
        *primed = None;
    }
    if text.is_empty() || text.chars().count() > MAX_CHARS || !super::eligible_text(&text) {
        return None;
    }
    if let Ok(last) = LAST_READ.lock() {
        if let Some((cached_text, json)) = last.as_ref() {
            if cached_text == &text {
                return Some(json.clone());
            }
        }
    }
    let (pid, address) = active_window().unwrap_or((0, String::new()));
    let pid = if pid == u64::from(std::process::id()) && address != "0x0" {
        // The panel is not the app the user selected in; report the app that had focus before it.
        let placement = PLACEMENT.lock().ok();
        match placement
            .as_ref()
            .filter(|placement| placement.panel.as_ref() == Some(&address))
            .and_then(|placement| placement.previous_focus.as_ref().map(|(_, pid)| *pid))
        {
            Some(previous_pid) => previous_pid,
            None => return None,
        }
    } else {
        pid
    };
    let (x, y) = cursor_position().unwrap_or((0.0, 0.0));
    let json = serde_json::json!({ "text": text, "pid": pid, "x": x, "y": y, "width": 0, "height": 0 }).to_string();
    if let Ok(mut last) = LAST_READ.lock() {
        *last = Some((text, json.clone()));
    }
    Some(json)
}

/// Records the focused window and current app windows before the panel opens.
pub fn watch(_x: f64, _y: f64, _width: f64, _height: f64) -> Result<(), String> {
    // The rule must exist before the panel window is created so it never takes focus and warps the pointer.
    ensure_panel_rule();
    let mut placement = PLACEMENT.lock().map_err(|_| "Panel state unavailable")?;
    let own_pid = u64::from(std::process::id());
    if let Some((pid, address)) = active_window() {
        if pid != own_pid && address != "0x0" {
            placement.previous_focus = Some((address, pid));
        }
    }
    Ok(())
}

pub fn take_outside_press() -> bool {
    false
}

pub fn stop_watch() {
    let panel = PLACEMENT.lock().ok().and_then(|mut placement| placement.panel.take());
    if let Some(panel) = panel {
        if let Ok(mut overrides) = OPACITY_OVERRIDES.lock() {
            overrides.retain(|(address, _)| address != &panel);
        }
    }
}

/// Keeps Omarchy's titlebar and Hyprland's border and shadow off the panel, so the app draws its own card.
fn ensure_panel_rule() {
    static INSTALLED: OnceLock<()> = OnceLock::new();
    INSTALLED.get_or_init(|| {
        let lua = format!(
            "hl.window_rule({{ match = {{ title = \"^{PANEL_TITLE}$\" }}, [\"hyprbars:no_bar\"] = true, border_size = 0, no_shadow = true, no_initial_focus = true, no_follow_mouse = true }})"
        );
        if hyprctl(&["eval", &lua], Duration::from_millis(500))
            .is_some_and(|output| String::from_utf8_lossy(&output).trim_start().starts_with("ok"))
        {
            return;
        }
        // Hyprland before the Lua dispatchers.
        for rule in [
            format!("noshadow,title:^{PANEL_TITLE}$"),
            format!("noinitialfocus,title:^{PANEL_TITLE}$"),
            format!("border_size 0,title:^{PANEL_TITLE}$"),
        ] {
            let _ = hyprctl(&["keyword", "windowrulev2", &rule], Duration::from_millis(500));
        }
    });
}

/// Moves the panel window to `(x, y)` in the compositor's layout.
/// Only Hyprland exposes window placement and focus control this way; elsewhere
/// the compositor decides where the panel opens.
pub fn place_panel(x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
    let _ = (width, height);
    if hyprctl(&["-j", "monitors"], Duration::from_millis(500)).is_none() {
        return Ok(());
    }
    ensure_panel_rule();
    let deadline = Instant::now() + PANEL_WAIT;
    let mut panel = None;
    while Instant::now() < deadline {
        let clients = own_clients();
        let known = PLACEMENT.lock().ok().and_then(|placement| placement.panel.clone());
        if let Some(address) = known.filter(|address| clients.iter().any(|(item, _, _)| item == address))
            .or_else(|| {
                clients
                    .iter()
                    .find(|(_, _, title)| title == PANEL_TITLE)
                    .map(|(address, _, _)| address.clone())
            })
        {
            panel = Some(address);
            break;
        }
        std::thread::sleep(Duration::from_millis(30));
    }
    let Some(address) = panel else {
        return Ok(());
    };
    let floating = own_clients()
        .into_iter()
        .find(|(item, _, _)| item == &address)
        .map(|(_, floating, _)| floating)
        .unwrap_or(false);
    if let Ok(mut placement) = PLACEMENT.lock() {
        placement.panel = Some(address.clone());
    }
    let spec = format!("address:{address}");
    apply_app_opacity(&address);
    if !floating {
        dispatch(
            &format!("hl.dsp.window.float({{ action = \"on\", window = \"{spec}\" }})"),
            &["setfloating", &spec],
        );
    }
    let legacy_target = format!("exact {} {},address:{}", x.round(), y.round(), address);
    let moved = dispatch(
        &format!(
            "hl.dsp.window.move({{ x = {}, y = {}, relative = false, window = \"{spec}\" }})",
            x.round(),
            y.round()
        ),
        &["movewindowpixel", &legacy_target],
    );
    let _ = moved;
    Ok(())
}
