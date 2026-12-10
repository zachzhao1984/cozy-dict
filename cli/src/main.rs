#[allow(dead_code)]
#[path = "../../ext/cozydict-native/src/dictionary.rs"]
mod dictionary;

use serde_json::Value;
use std::io::{self, Write};

fn has_han(text: &str) -> bool {
    text.chars().any(|c| matches!(c as u32, 0x3400..=0x4dbf | 0x4e00..=0x9fff | 0xf900..=0xfaff | 0x20000..=0x323af))
}

fn run() -> Result<bool, String> {
    let mut json = false;
    let mut words = Vec::new();
    let mut options = true;
    for arg in std::env::args().skip(1) {
        match arg.as_str() {
            "--" if options => options = false,
            "-h" | "--help" if options => {
                println!("Cozydict — offline English and Chinese dictionary\n\nUsage: cozydict [--json] <word or phrase>\n\n  --json    Print structured JSON\n  -h, --help  Show this help");
                return Ok(true);
            }
            "--json" if options => json = true,
            value if options && value.starts_with('-') => return Err(format!("Unknown option: {value}")),
            _ => words.push(arg),
        }
    }
    let query = words.join(" ").replace(['‘', '’'], "'").split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
    if query.is_empty() { return Err("Usage: cozydict [--json] <word or phrase>".into()); }
    let reverse = has_han(&query);
    let raw = if reverse { dictionary::reverse_lookup(&query)? } else { dictionary::lookup(&query)? };
    let entries: Vec<Value> = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    if json { println!("{raw}"); }
    else if entries.is_empty() { eprintln!("No results for: {query}"); }
    else if reverse {
        for entry in &entries {
            let word = entry["word"].as_str().unwrap_or("");
            let meaning = entry["zh"].as_str().or_else(|| entry["zhHant"].as_str()).unwrap_or("");
            println!("{word}\t{meaning}");
        }
    } else {
        for (index, entry) in entries.iter().enumerate() {
            if index != 0 { println!(); }
            print!("{}", entry["word"].as_str().unwrap_or(&query));
            if let Some(ipa) = entry["ipaUs"].as_str() { print!("  /{ipa}/"); }
            println!();
            if let Some(senses) = entry["senses"].as_array() {
                for sense in senses {
                    let pos = sense["pos"].as_str().unwrap_or("");
                    let zh = sense["zh"].as_str().or_else(|| sense["zhHant"].as_str()).unwrap_or("");
                    let en = sense["en"].as_str().unwrap_or("");
                    println!("  {pos}  {zh}  {en}");
                    if let Some(examples) = sense["examples"].as_array() {
                        for example in examples {
                            if let Some(text) = example["en"].as_str() { println!("    {text}"); }
                            if let Some(text) = example["zh"].as_str().or_else(|| example["zhHant"].as_str()) { println!("    {text}"); }
                        }
                    }
                }
            }
        }
    }
    io::stdout().flush().map_err(|e| e.to_string())?;
    Ok(!entries.is_empty())
}

fn main() {
    match run() {
        Ok(true) => {},
        Ok(false) => std::process::exit(1),
        Err(error) => { eprintln!("cozydict: {error}"); std::process::exit(2); }
    }
}
