use nsh_core::prelude::*;

mod dictionary;
mod speech;

#[native_module("lexicon-native")]
fn native(registry: &mut Registry) {
    registry.module::<Dictionary>().module::<Speech>();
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
}

/// Pronunciation through the installed desktop speech engine.
#[module]
pub struct Speech;

#[module]
impl Speech {
    /// Plays a word in the selected English accent and resolves after playback.
    pub async fn speak(text: String, accent: String) -> Result<(), String> {
        blocking(move || speech::speak(&text, &accent))
            .await
            .map_err(|error| error.to_string())?
    }
}
