use std::process::Command;
#[cfg(target_os = "macos")]
use std::sync::Mutex;

#[cfg(target_os = "macos")]
static MACOS_VOICES: Mutex<Option<String>> = Mutex::new(None);

pub fn speak(text: &str, accent: &str) -> Result<(), String> {
    if text.trim().is_empty() || text.len() > 2_048 || text.contains('\0') {
        return Err("Invalid pronunciation text".into());
    }
    if !matches!(accent, "en-US" | "en-GB") {
        return Err("Unsupported pronunciation accent".into());
    }
    speak_on_desktop(text, accent)
}

#[cfg(target_os = "macos")]
fn cached_voices(
    cache: &Mutex<Option<String>>,
    load: impl FnOnce() -> Result<String, String>,
) -> Result<String, String> {
    let mut voices = cache.lock().map_err(|_| "Voice cache unavailable")?;
    if voices.is_none() {
        *voices = Some(load()?);
    }
    Ok(voices.as_ref().expect("voice list initialized").clone())
}

#[cfg(target_os = "macos")]
fn speak_on_desktop(text: &str, accent: &str) -> Result<(), String> {
    let voices = cached_voices(&MACOS_VOICES, || {
        let output = Command::new("/usr/bin/say")
            .args(["-v", "?"])
            .output()
            .map_err(|error| error.to_string())?;
        if !output.status.success() {
            return Err("Could not list macOS voices".into());
        }
        Ok(String::from_utf8_lossy(&output.stdout).into_owned())
    })?;

    let preferred = if accent == "en-US" {
        ["Samantha", "Alex", "Ava", "Evan", "Joelle"]
    } else {
        ["Daniel", "Serena", "Kate", "Stephanie", "Oliver"]
    };
    let locale = accent.replace('-', "_");
    let voice = voices
        .lines()
        .filter_map(|line| {
            line.split_once('#')?
                .0
                .trim_end()
                .rsplit_once(char::is_whitespace)
        })
        .filter(|(_, language)| *language == locale)
        .map(|(name, _)| name.trim_end())
        .min_by_key(|name| {
            preferred
                .iter()
                .position(|candidate| name.split(" (").next() == Some(*candidate))
                .unwrap_or(preferred.len())
        })
        .ok_or_else(|| format!("No installed macOS voice for {accent}"))?;
    run(Command::new("/usr/bin/say").args(["-v", voice, "--", text]))
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::cached_voices;
    use std::cell::Cell;
    use std::sync::Mutex;

    #[test]
    fn caches_successful_voice_lists_but_retries_failures() {
        let cache = Mutex::new(None);
        let calls = Cell::new(0);
        let failed = cached_voices(&cache, || {
            calls.set(calls.get() + 1);
            Err("temporary failure".into())
        });
        assert!(failed.is_err());
        let load = || {
            calls.set(calls.get() + 1);
            Ok("Samantha en_US # English".to_owned())
        };
        assert_eq!(cached_voices(&cache, load).unwrap(), "Samantha en_US # English");
        assert_eq!(cached_voices(&cache, load).unwrap(), "Samantha en_US # English");
        assert_eq!(calls.get(), 2);
    }
}

#[cfg(target_os = "windows")]
fn speak_on_desktop(text: &str, accent: &str) -> Result<(), String> {
    use std::os::windows::process::CommandExt;

    const SPEAK: &str = r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$speech = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $voice = $speech.GetInstalledVoices() | Where-Object {
        $_.Enabled -and $_.VoiceInfo.Culture.Name -eq $env:LEXICON_SPEECH_ACCENT
    } | Select-Object -First 1
    if (-not $voice) { throw 'No installed Windows voice for selected accent' }
    $speech.SelectVoice($voice.VoiceInfo.Name)
    $speech.Speak($env:LEXICON_SPEECH_TEXT)
} finally { $speech.Dispose() }
"#;
    run(Command::new("powershell.exe")
        .creation_flags(0x08000000)
        .env("LEXICON_SPEECH_ACCENT", accent)
        .env("LEXICON_SPEECH_TEXT", text)
        .args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            SPEAK,
        ]))
}

#[cfg(target_os = "linux")]
fn speak_on_desktop(text: &str, accent: &str) -> Result<(), String> {
    let accent = accent.to_ascii_lowercase();
    for executable in ["espeak-ng", "espeak"] {
        let result = Command::new(executable)
            .args(["-v", &accent, "--", text])
            .output();
        match result {
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            result => return check_output(result),
        }
    }
    Err("Install eSpeak NG for offline pronunciation on Linux".into())
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
fn speak_on_desktop(_: &str, _: &str) -> Result<(), String> {
    Err("System pronunciation requires a desktop platform".into())
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn run(command: &mut Command) -> Result<(), String> {
    check_output(command.output())
}

#[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
fn check_output(result: std::io::Result<std::process::Output>) -> Result<(), String> {
    let output = result.map_err(|error| error.to_string())?;
    if output.status.success() {
        return Ok(());
    }
    let reason = String::from_utf8_lossy(&output.stderr);
    Err(format!(
        "System speech failed ({}): {}",
        output.status,
        reason.trim()
    ))
}
