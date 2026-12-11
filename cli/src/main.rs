#[allow(dead_code)]
#[path = "../../ext/cozydict-native/src/dictionary.rs"]
mod dictionary;

use anstream::{AutoStream, ColorChoice};
use serde_json::Value;
use std::io::{self, Write};

const RESET: &str = "\x1b[0m";
const WORD: &str = "\x1b[1;96m";
const POS: &str = "\x1b[33m";
const MEANING: &str = "\x1b[32m";
const ENGLISH_MEANING: &str = "\x1b[38;5;208m";
const ERROR: &str = "\x1b[31m";

// A forced-color environment must not put escape codes in a pipe or file.
fn stream<S: anstream::stream::RawStream>(output: S) -> AutoStream<S> {
    if output.is_terminal() && std::env::var_os("TERM").as_deref() != Some(std::ffi::OsStr::new("dumb")) {
        AutoStream::auto(output)
    } else {
        AutoStream::new(output, ColorChoice::Never)
    }
}

struct SenseGroup<'a> {
    key: String,
    label: String,
    senses: Vec<&'a Value>,
}

fn group_senses(senses: &[Value]) -> Vec<SenseGroup<'_>> {
    let mut groups: Vec<SenseGroup<'_>> = Vec::new();
    for sense in senses {
        let pos = sense["pos"].as_str().unwrap_or("").trim();
        let key = pos.strip_suffix('.').unwrap_or(pos).trim().to_lowercase();
        if let Some(group) = groups.iter_mut().find(|group| group.key == key) {
            group.senses.push(sense);
        } else {
            groups.push(SenseGroup { key, label: if pos.is_empty() { "Other" } else { pos }.into(), senses: vec![sense] });
        }
    }
    groups
}

fn group_ipa(group: &SenseGroup<'_>, fallback: Option<&str>) -> Vec<String> {
    let mut values = Vec::new();
    for sense in &group.senses {
        if let Some(ipa) = sense["ipaUk"].as_str().map(str::trim).filter(|ipa| !ipa.is_empty()) {
            if !values.iter().any(|value| value == ipa) { values.push(ipa.to_owned()); }
        }
    }
    if values.is_empty() {
        if let Some(ipa) = fallback.map(str::trim).filter(|ipa| !ipa.is_empty()) { values.push(ipa.to_owned()); }
    }
    values
}

fn has_han(text: &str) -> bool {
    text.chars().any(|c| matches!(c as u32, 0x3400..=0x4dbf | 0x4e00..=0x9fff | 0xf900..=0xfaff | 0x20000..=0x323af))
}

fn run(args: &[String]) -> Result<bool, Box<dyn std::error::Error>> {
    let mut json = false;
    let mut words = Vec::new();
    let mut options = true;
    for arg in args {
        match arg.as_str() {
            "--" if options => options = false,
            "-h" | "--help" if options => {
                println!("Cozydict — offline English and Chinese dictionary\n\nUsage: cozydict [--json] <word or phrase>\n\n  --json    Print structured JSON\n  -h, --help  Show this help");
                return Ok(true);
            }
            "--json" if options => json = true,
            value if options && value.starts_with('-') => return Err(format!("Unknown option: {value}").into()),
            _ => words.push(arg.as_str()),
        }
    }
    let query = words.join(" ").replace(['‘', '’'], "'").split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
    if query.is_empty() { return Err("Usage: cozydict [--json] <word or phrase>".into()); }
    let reverse = has_han(&query);
    let raw = if reverse { dictionary::reverse_lookup(&query)? } else { dictionary::lookup(&query)? };
    let entries: Vec<Value> = serde_json::from_str(&raw)?;
    let mut out = stream(io::stdout());
    if json { writeln!(out, "{raw}")?; }
    else if entries.is_empty() { writeln!(stream(io::stderr()), "{ERROR}No results for: {query}{RESET}")?; }
    else if reverse {
        for entry in &entries {
            let word = entry["word"].as_str().unwrap_or("");
            let meaning = entry["zh"].as_str().or_else(|| entry["zhHant"].as_str()).unwrap_or("");
            writeln!(out, "{WORD}{word}{RESET}\t{MEANING}{meaning}{RESET}")?;
        }
    } else {
        for (index, entry) in entries.iter().enumerate() {
            if index != 0 { writeln!(out)?; }
            writeln!(out, "{WORD}{}{RESET}", entry["word"].as_str().unwrap_or(&query))?;
            if let Some(senses) = entry["senses"].as_array() {
                let groups = group_senses(senses);
                if groups.is_empty() {
                    if let Some(ipa) = entry["ipaUk"].as_str().map(str::trim).filter(|ipa| !ipa.is_empty()) {
                        writeln!(out, "  UK /{ipa}/")?;
                    }
                }
                for (group_index, group) in groups.iter().enumerate() {
                    if group_index > 0 { writeln!(out)?; }
                    write!(out, "{POS}{}{RESET}", group.label)?;
                    // Entry-level IPA may belong to another part of speech.
                    let fallback = if groups.len() == 1 { entry["ipaUk"].as_str() } else { None };
                    let values = group_ipa(group, fallback);
                    if !values.is_empty() { write!(out, "  UK /{}/", values.join("/ · /"))?; }
                    writeln!(out)?;
                    for (sense_index, sense) in group.senses.iter().enumerate() {
                        if sense_index > 0 { writeln!(out)?; }
                        let zh = sense["zh"].as_str().or_else(|| sense["zhHant"].as_str()).unwrap_or("");
                        let en = sense["en"].as_str().unwrap_or("");
                        writeln!(out, "  {}. {MEANING}{zh}{RESET}  {ENGLISH_MEANING}{en}{RESET}", sense_index + 1)?;
                        if let Some(examples) = sense["examples"].as_array() {
                            for example in examples {
                                if let Some(text) = example["en"].as_str() { writeln!(out, "     {text}")?; }
                                if let Some(text) = example["zh"].as_str().or_else(|| example["zhHant"].as_str()) { writeln!(out, "     {text}")?; }
                            }
                        }
                    }
                }
            }
        }
    }
    out.flush()?;
    Ok(!entries.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn groups_parts_of_speech_in_first_seen_order_and_keeps_pronunciations() {
        let senses = vec![
            json!({"pos": "v.", "ipaUk": "first"}),
            json!({"pos": "n.", "ipaUk": "noun"}),
            json!({"pos": " V ", "ipaUk": "second"}),
            json!({"pos": "v", "ipaUk": "first"}),
            json!({"pos": null}),
            json!({"pos": ""}),
        ];
        let groups = group_senses(&senses);
        assert_eq!(groups.iter().map(|g| g.label.as_str()).collect::<Vec<_>>(), ["v.", "n.", "Other"]);
        assert_eq!(groups[0].senses.len(), 3);
        assert_eq!(groups[2].senses.len(), 2);
        assert_eq!(group_ipa(&groups[0], None), ["first", "second"]);
        assert_eq!(group_ipa(&groups[1], Some("entry")), ["noun"]);
        assert!(group_ipa(&groups[2], None).is_empty());
        assert_eq!(group_ipa(&groups[2], Some("entry")), ["entry"]);
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let json = args.iter().take_while(|arg| arg.as_str() != "--").any(|arg| arg == "--json");
    match run(&args) {
        Ok(true) => {},
        Ok(false) => std::process::exit(1),
        Err(error) => {
            let stderr = io::stderr();
            if json { let _ = writeln!(stderr.lock(), "cozydict: {error}"); }
            else { let _ = writeln!(stream(stderr), "{ERROR}cozydict: {error}{RESET}"); }
            std::process::exit(2)
        }
    }
}
