#[cfg(any(target_os = "windows", target_os = "linux"))]
use std::process::Command;
#[cfg(target_os = "macos")]
use std::sync::Mutex;

#[cfg(target_os = "macos")]
static MACOS_SPEECH: Mutex<()> = Mutex::new(());

fn validate(text: &str, accent: &str) -> Result<(), String> {
    if text.trim().is_empty() || text.len() > 2_048 || text.contains('\0') {
        return Err("Invalid pronunciation text".into());
    }
    if !matches!(accent, "en-US" | "en-GB") {
        return Err("Unsupported pronunciation accent".into());
    }
    Ok(())
}

pub fn speak(text: &str, accent: &str) -> Result<(), String> {
    validate(text, accent)?;
    speak_on_desktop(text, accent)
}

pub fn synthesize_online(text: &str, accent: &str) -> Result<Vec<u8>, String> {
    use edge_tts_rust::{EdgeTtsClient, SpeakOptions, DEFAULT_OUTPUT_FORMAT_MP3};
    use std::time::Duration;

    validate(text, accent)?;
    let voice = if accent == "en-US" { "en-US-AriaNeural" } else { "en-GB-SoniaNeural" };
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|error| error.to_string())?;
    runtime.block_on(async {
        let client = EdgeTtsClient::builder()
            .connect_timeout(Duration::from_secs(3))
            .receive_timeout(Duration::from_secs(5))
            .ws_pool_size(0)
            .ws_warmup(false)
            .build()
            .map_err(|error| error.to_string())?;
        let options = SpeakOptions {
            voice: voice.into(),
            output_format: DEFAULT_OUTPUT_FORMAT_MP3.into(),
            ..SpeakOptions::default()
        };
        let result = tokio::time::timeout(Duration::from_secs(8), client.synthesize(text, options))
            .await
            .map_err(|_| "Online pronunciation timed out".to_owned())?
            .map_err(|error| error.to_string())?;
        if result.audio.is_empty() || result.audio.len() > 8 * 1024 * 1024 {
            return Err("Invalid online pronunciation audio".into());
        }
        Ok(result.audio.to_vec())
    })
}

#[cfg(test)]
mod tests {
    use super::synthesize_online;

    #[test]
    fn rejects_invalid_online_input_before_network_access() {
        assert!(synthesize_online("", "en-US").is_err());
        assert!(synthesize_online("hello", "fr-FR").is_err());
        assert!(synthesize_online("hello\0world", "en-GB").is_err());
    }

    #[test]
    #[ignore = "requires access to Microsoft's online speech service"]
    fn edge_synthesizes_both_english_accents() {
        for accent in ["en-US", "en-GB"] {
            let audio = synthesize_online("hello", accent).unwrap();
            assert!(audio.len() > 1000, "empty or truncated audio for {accent}");
        }
    }
}

#[cfg(target_os = "macos")]
fn speak_on_desktop(text: &str, accent: &str) -> Result<(), String> {
    use std::ffi::{CStr, CString, c_char};

    unsafe extern "C" {
        fn cozydict_macos_speak(text: *const c_char, accent: *const c_char) -> *mut c_char;
        fn free(ptr: *mut std::ffi::c_void);
    }

    let _guard = MACOS_SPEECH.lock().map_err(|_| "Speech engine unavailable")?;
    let text = CString::new(text).map_err(|_| "Invalid pronunciation text")?;
    let accent = CString::new(accent).map_err(|_| "Unsupported pronunciation accent")?;
    // The native function copies both strings and returns a malloc-owned error.
    let error = unsafe { cozydict_macos_speak(text.as_ptr(), accent.as_ptr()) };
    if error.is_null() {
        return Ok(());
    }
    let message = unsafe { CStr::from_ptr(error).to_string_lossy().into_owned() };
    unsafe { free(error.cast()) };
    Err(message)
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

#[cfg(target_os = "windows")]
fn run(command: &mut Command) -> Result<(), String> {
    check_output(command.output())
}

#[cfg(any(target_os = "windows", target_os = "linux"))]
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
