use std::ffi::{c_char, c_int, c_void};
use std::sync::Mutex;

// Kanti's weights, scratch buffers, and initialization are process-global.
static ENGINE: Mutex<()> = Mutex::new(());
const MAX_TEXT_BYTES: usize = 2048;
const MAX_AUDIO_BYTES: usize = 16 * 1024 * 1024;

unsafe extern "C" {
    fn esp_g2p_text_to_ids(text: *const c_char, ids: *mut u8, capacity: c_int, prosody: *mut u8) -> c_int;
    fn kt_say(text: *const c_char, seed: u32, sink: extern "C" fn(*const i16, c_int, *mut c_void), user: *mut c_void) -> c_int;
}

struct Output {
    pcm: Vec<u8>,
    failed: bool,
}

extern "C" fn collect(pcm: *const i16, count: c_int, user: *mut c_void) {
    // Kanti invokes this synchronously with a live Output and a valid sample buffer.
    let output = unsafe { &mut *user.cast::<Output>() };
    if output.failed { return; }
    if pcm.is_null() || !(1..=192).contains(&count) {
        output.failed = true;
        return;
    }
    let bytes = count as usize * 2;
    if output.pcm.len() > MAX_AUDIO_BYTES - bytes || output.pcm.try_reserve(bytes).is_err() {
        output.failed = true;
        return;
    }
    for sample in unsafe { std::slice::from_raw_parts(pcm, count as usize) } {
        output.pcm.extend_from_slice(&sample.to_le_bytes());
    }
}

pub fn synthesize(text: &str) -> Result<Vec<u8>, String> {
    if text.trim().is_empty() || text.len() > MAX_TEXT_BYTES || text.contains('\0') {
        return Err("Invalid example sentence".into());
    }
    // The upstream parser has lookahead; supply extra NUL padding at the end.
    let mut input = Vec::with_capacity(text.len() + 4);
    input.extend_from_slice(text.as_bytes());
    input.extend_from_slice(&[0; 4]);
    let _guard = ENGINE.lock().map_err(|_| "Example speech engine unavailable")?;
    // kt_say has a 1024-ID buffer. A larger preflight buffer detects truncation.
    let mut ids = [0u8; 8192];
    let count = unsafe { esp_g2p_text_to_ids(input.as_ptr().cast(), ids.as_mut_ptr(), ids.len() as c_int, std::ptr::null_mut()) };
    if !(3..1024).contains(&count) {
        return Err("Example sentence cannot be synthesized or is too long".into());
    }
    let mut output = Output { pcm: Vec::new(), failed: false };
    let samples = unsafe { kt_say(input.as_ptr().cast(), 0x5eed1234, collect, (&mut output as *mut Output).cast()) };
    if output.failed || samples <= 0 || (samples as usize).checked_mul(2) != Some(output.pcm.len()) {
        return Err("Example speech synthesis failed or exceeded its audio limit".into());
    }
    let data_len = output.pcm.len() as u32;
    let mut wav = Vec::with_capacity(44 + output.pcm.len());
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_len).to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&24_000u32.to_le_bytes());
    wav.extend_from_slice(&48_000u32.to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_len.to_le_bytes());
    wav.extend_from_slice(&output.pcm);
    Ok(wav)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_input_is_rejected() {
        for text in ["", "  ", "hello\0world", &"a".repeat(MAX_TEXT_BYTES + 1), &"9 ".repeat(500)] {
            assert!(synthesize(text).is_err(), "accepted {text:?}");
        }
    }

    #[test]
    fn produces_pcm_wave_for_long_sentence() {
        let audio = synthesize("The curious little cat walked across the sunny garden, then rested quietly beside the old wooden gate.").unwrap();
        assert_eq!(&audio[..4], b"RIFF");
        assert_eq!(u32::from_le_bytes(audio[4..8].try_into().unwrap()) as usize, audio.len() - 8);
        assert_eq!(&audio[8..16], b"WAVEfmt ");
        assert_eq!(&audio[20..24], &[1, 0, 1, 0]);
        assert_eq!(u32::from_le_bytes(audio[24..28].try_into().unwrap()), 24_000);
        assert_eq!(&audio[32..36], &[2, 0, 16, 0]);
        assert_eq!(&audio[36..40], b"data");
        assert_eq!(u32::from_le_bytes(audio[40..44].try_into().unwrap()) as usize, audio.len() - 44);
        assert!(audio.len() > 44 + 24_000 * 2 * 5, "the example should exceed five seconds");
        assert!(audio[44..].iter().any(|&b| b != 0));
    }

    #[test]
    fn renders_beyond_one_phoneme_piece() {
        let short = synthesize("The cat sleeps.").unwrap();
        let long = synthesize(&"The cat sleeps. ".repeat(35)).unwrap();
        assert!(long.len() > short.len() * 20);
    }

    #[test]
    fn concurrent_synthesis_is_deterministic() {
        let workers: Vec<_> = (0..3).map(|_| std::thread::spawn(|| synthesize("Hello, world!").unwrap())).collect();
        let results: Vec<_> = workers.into_iter().map(|w| w.join().unwrap()).collect();
        assert!(results.windows(2).all(|pair| pair[0] == pair[1]));
    }
}
