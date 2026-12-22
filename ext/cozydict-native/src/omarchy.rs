//! Reads the current Omarchy theme for the optional Omarchy appearance.
use std::path::PathBuf;

#[cfg(target_os = "linux")]
fn omarchy_home() -> Option<PathBuf> {
    let looks_installed = |path: &PathBuf| path.join("themes").is_dir() || path.join("bin").is_dir();
    if let Some(path) = std::env::var_os("OMARCHY_PATH") {
        let path = PathBuf::from(path);
        if looks_installed(&path) {
            return Some(path);
        }
    }
    if let Some(home) = std::env::var_os("HOME") {
        let path = PathBuf::from(home).join(".local/share/omarchy");
        if looks_installed(&path) {
            return Some(path);
        }
    }
    let path = PathBuf::from("/usr/share/omarchy");
    looks_installed(&path).then_some(path)
}

#[cfg(target_os = "linux")]
fn current_dir() -> Option<PathBuf> {
    let base = match std::env::var_os("XDG_STATE_HOME") {
        Some(path) if !path.is_empty() => PathBuf::from(path),
        _ => PathBuf::from(std::env::var_os("HOME")?).join(".local/state"),
    };
    Some(base.join("omarchy").join("current"))
}

pub fn available() -> bool {
    #[cfg(target_os = "linux")]
    { omarchy_home().is_some() }
    #[cfg(not(target_os = "linux"))]
    { false }
}

pub fn set_translucent(enabled: bool) {
    #[cfg(target_os = "linux")]
    { crate::selection::linux::set_app_opacity(enabled); }
    #[cfg(not(target_os = "linux"))]
    { let _ = enabled; }
}

/// Returns the current theme's name, generation, light-mode marker and raw colors.toml.
pub fn theme() -> Option<String> {
    #[cfg(target_os = "linux")]
    {
        let current = current_dir()?;
        let theme = current.join("theme");
        let colors = std::fs::read_to_string(theme.join("colors.toml")).ok()?;
        let text = |name: &str| std::fs::read_to_string(current.join(name)).unwrap_or_default().trim().to_owned();
        Some(
            serde_json::json!({
                "name": text("theme.name"),
                "generation": text("theme.generation"),
                "lightMode": theme.join("light.mode").exists(),
                "colors": colors,
            })
            .to_string(),
        )
    }
    #[cfg(not(target_os = "linux"))]
    { None }
}
