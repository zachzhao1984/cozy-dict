use std::collections::{BTreeMap, HashSet};
use std::io::Cursor;
use std::sync::Mutex;

use rusqlite::{Connection, MAIN_DB, Row, params};
use serde::Serialize;
use zip::ZipArchive;

const ARCHIVE: &[u8] = include_bytes!("../data/open-learner-dict-1.1.0-sqlite.zip");
const DATABASE_SIZE: usize = 78_024_704;
static DATABASE: Mutex<Option<Connection>> = Mutex::new(None);

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

fn open() -> Result<Connection> {
    let mut archive = ZipArchive::new(Cursor::new(ARCHIVE))?;
    let database = archive.by_name("open-learner-dict.sqlite")?;
    if database.size() != DATABASE_SIZE as u64 {
        return Err("Unexpected dictionary database size".into());
    }
    let mut db = Connection::open_in_memory()?;
    db.deserialize_read_exact(MAIN_DB, database, DATABASE_SIZE, true)?;
    Ok(db)
}

fn query<T: Serialize>(
    run: impl FnOnce(&Connection) -> Result<T>,
) -> std::result::Result<String, String> {
    let result = || -> Result<String> {
        let mut database = DATABASE
            .lock()
            .map_err(|_| "Dictionary connection unavailable")?;
        if database.is_none() {
            *database = Some(open()?);
        }
        let data = run(database.as_ref().expect("initialized connection"))?;
        Ok(serde_json::to_string(&data)?)
    };
    result().map_err(|error| error.to_string())
}

pub fn search(key: &str) -> std::result::Result<String, String> {
    if key.is_empty() || key.len() > 512 {
        return Ok("[]".into());
    }
    query(|db| {
        let mut statement = db.prepare_cached(
            "SELECT DISTINCT key FROM lookup WHERE key >= ?1 AND key < ?2 ORDER BY key LIMIT 10",
        )?;
        let end = format!("{key}\u{10ffff}");
        let rows = statement.query_map(params![key, end], |row| row.get::<_, String>(0))?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    })
}

pub fn lookup(key: &str) -> std::result::Result<String, String> {
    if key.is_empty() || key.len() > 512 {
        return Ok("[]".into());
    }
    query(|db| {
        let mut statement = db.prepare_cached(
            "SELECT DISTINCT layer, id FROM lookup WHERE key = ?1
             ORDER BY CASE layer WHEN 'core' THEN 0 WHEN 'phrase' THEN 1 WHEN 'inflection' THEN 2
                                 WHEN 'proper' THEN 3 WHEN 'collocation' THEN 4 ELSE 5 END, id",
        )?;
        let routes = statement.query_map([key], |row| Ok((row.get(0)?, row.get(1)?)))?;
        let mut entries = Vec::new();
        for route in routes {
            let (layer, id): (String, String) = route?;
            entries.push(load_entry(db, layer, &id)?);
        }
        Ok(entries)
    })
}

pub fn reverse_lookup(term: &str) -> std::result::Result<String, String> {
    if term.is_empty() || term.len() > 512 {
        return Ok("[]".into());
    }
    query(|db| {
        let mut statement = db.prepare_cached(
            "SELECT e.id, lower(e.word), e.word, s.zh, s.zh_hant,
                    e.layer != 'core', e.rank, s.idx
             FROM senses s JOIN entries e ON e.id = s.entry_id
             WHERE instr(s.zh, ?1) > 0 OR instr(s.zh_hant, ?1) > 0
             UNION ALL
             SELECT p.id, lower(p.phrase), p.phrase, s.zh, s.zh_hant, 0, NULL, s.idx
             FROM phrase_senses s JOIN phrases p ON p.id = s.phrase_id
             WHERE instr(s.zh, ?1) > 0 OR instr(s.zh_hant, ?1) > 0",
        )?;
        let rows = statement.query_map([term], |row| {
            let entry = RelatedEntry::read(row)?;
            let exactness = [entry.zh.as_deref(), entry.zh_hant.as_deref()]
                .into_iter()
                .flatten()
                .map(|definition| definition_rank(definition, term))
                .min()
                .unwrap_or(2);
            let supplemental: bool = row.get(5)?;
            let frequency = row.get::<_, Option<i64>>(6)?.unwrap_or(i64::MAX);
            let sense_index: i64 = row.get(7)?;
            Ok(((exactness, supplemental, frequency, sense_index), entry))
        })?;
        let mut hits = rows.collect::<rusqlite::Result<Vec<_>>>()?;
        hits.sort_unstable_by(|(a_rank, a), (b_rank, b)| {
            a_rank.cmp(b_rank)
                .then(a.query.cmp(&b.query))
                .then(a.id.cmp(&b.id))
        });
        let mut seen = HashSet::new();
        Ok(hits
            .into_iter()
            .filter_map(|(_, entry)| seen.insert(entry.query.clone()).then_some(entry))
            .take(30)
            .collect::<Vec<_>>())
    })
}

fn definition_rank(definition: &str, term: &str) -> u8 {
    if definition.trim() == term {
        return 0;
    }
    match definition
        .split([',', '，', '、', ';', '；'])
        .position(|part| part.trim() == term)
    {
        Some(0) => 0,
        Some(_) => 1,
        None => 2,
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Entry {
    id: String,
    layer: String,
    word: String,
    ipa_us: Option<String>,
    ipa_uk: Option<String>,
    level: Option<String>,
    exam_tags: Vec<String>,
    inflections: BTreeMap<String, String>,
    syllables: Option<String>,
    senses: Vec<Sense>,
    word_family: Vec<FamilyEntry>,
    phrases: Vec<RelatedEntry>,
    collocations: Vec<RelatedEntry>,
    proper_names: Vec<RelatedEntry>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Sense {
    pos: Option<String>,
    ipa_us: Option<String>,
    ipa_uk: Option<String>,
    grammar_tag: Option<String>,
    zh: Option<String>,
    zh_hant: Option<String>,
    en: Option<String>,
    examples: Vec<Example>,
    synonyms: Vec<String>,
    antonyms: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Example {
    en: String,
    zh: Option<String>,
    zh_hant: Option<String>,
}

#[derive(Serialize)]
struct FamilyEntry {
    word: String,
    available: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RelatedEntry {
    id: String,
    query: String,
    word: String,
    zh: Option<String>,
    zh_hant: Option<String>,
}

impl RelatedEntry {
    fn read(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            query: row.get(1)?,
            word: row.get(2)?,
            zh: row.get(3)?,
            zh_hant: row.get(4)?,
        })
    }
}

impl Sense {
    fn read(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            pos: row.get(1)?,
            zh: row.get(2)?,
            zh_hant: row.get(3)?,
            en: row.get(4)?,
            ipa_us: row.get(5)?,
            ipa_uk: row.get(6)?,
            grammar_tag: row.get(7)?,
            examples: Vec::new(),
            synonyms: Vec::new(),
            antonyms: Vec::new(),
        })
    }
}

fn load_entry(db: &Connection, layer: String, id: &str) -> Result<Entry> {
    let (head, senses) = match layer.as_str() {
        "core" | "gloss" | "inflection" => (
            "SELECT word, ipa_us, ipa_uk, level, syllables, exam_tags, inflections FROM entries WHERE id = ?1",
            "SELECT sense_id, pos, zh, zh_hant, en_short, ipa_us, ipa_uk, grammar_tag FROM senses WHERE entry_id = ?1 ORDER BY idx",
        ),
        "phrase" => (
            "SELECT phrase, NULL, NULL, level, NULL, NULL, NULL FROM phrases WHERE id = ?1",
            "SELECT sense_id, pos, zh, zh_hant, en_short, NULL, NULL, NULL FROM phrase_senses WHERE phrase_id = ?1 ORDER BY idx",
        ),
        "proper" => (
            "SELECT COALESCE(display, word), NULL, NULL, NULL, NULL, NULL, NULL FROM proper WHERE id = ?1",
            "SELECT NULL, type, zh, zh_hant, NULL, NULL, NULL, NULL FROM proper_names WHERE proper_id = ?1 ORDER BY idx",
        ),
        "collocation" => (
            "SELECT collocation, NULL, NULL, NULL, NULL, NULL, NULL FROM collocations WHERE id = ?1",
            "SELECT NULL, NULL, zh, zh_hant, NULL, NULL, NULL, NULL FROM collocations WHERE id = ?1",
        ),
        _ => return Err(format!("Unknown dictionary layer: {layer}").into()),
    };
    let (mut entry, exam_tags, inflections) = db.prepare_cached(head)?.query_row([id], |row| {
        Ok((Entry {
            id: id.into(),
            word: row.get(0)?,
            ipa_us: row.get(1)?,
            ipa_uk: row.get(2)?,
            level: row.get(3)?,
            exam_tags: Vec::new(),
            inflections: BTreeMap::new(),
            syllables: row.get(4)?,
            layer,
            senses: Vec::new(),
            word_family: Vec::new(),
            phrases: Vec::new(),
            collocations: Vec::new(),
            proper_names: Vec::new(),
        }, row.get::<_, Option<String>>(5)?, row.get::<_, Option<String>>(6)?))
    })?;
    if let Some(tags) = exam_tags {
        entry.exam_tags = serde_json::from_str(&tags)?;
    }

    if let Some(inflections) = inflections {
        entry.inflections = serde_json::from_str(&inflections)?;
    }

    let mut statement = db.prepare_cached(senses)?;
    let mut rows = statement.query([id])?;
    while let Some(row) = rows.next()? {
        let mut sense = Sense::read(row)?;
        if let Some(sense_id) = row.get::<_, Option<String>>(0)? {
            load_examples_and_relations(db, &sense_id, &mut sense)?;
        }
        entry.senses.push(sense);
    }
    if matches!(entry.layer.as_str(), "core" | "gloss" | "inflection") {
        load_sidebar(db, &mut entry)?;
    }
    Ok(entry)
}

fn load_sidebar(db: &Connection, entry: &mut Entry) -> rusqlite::Result<()> {
    let word = entry.word.to_lowercase();
    let mut family = db.prepare_cached(
        "SELECT j.value, EXISTS(SELECT 1 FROM lookup l WHERE l.key = lower(j.value))
         FROM entries e, json_each(e.word_family) j WHERE e.id = ?1 ORDER BY j.key",
    )?;
    entry.word_family = family.query_map([&entry.id], |row| {
        Ok(FamilyEntry { word: row.get(0)?, available: row.get(1)? })
    })?.collect::<rusqlite::Result<_>>()?;
    entry.phrases = related_entries(
        db,
        "SELECT p.id, p.phrase, p.phrase, s.zh, s.zh_hant FROM phrases p
         JOIN phrase_senses s ON s.phrase_id = p.id AND s.idx = 1
         WHERE instr(' ' || lower(p.phrase) || ' ', ' ' || ?1 || ' ') > 0
         ORDER BY length(p.phrase), p.phrase LIMIT 4",
        [&word],
    )?;
    entry.collocations = related_entries(
        db,
        "SELECT c.id, c.collocation, c.collocation, c.zh, c.zh_hant FROM collocation_headwords h
         JOIN collocations c ON c.id = h.collocation_id WHERE h.headword = ?1
         ORDER BY c.collocation LIMIT 4",
        [&word],
    )?;
    // Very short words match too many unrelated names to make a useful list.
    if word.chars().count() >= 3 {
        let end = format!("{word}\u{10ffff}");
        entry.proper_names = related_entries(
            db,
            "SELECT p.id, l.key, COALESCE(p.display, p.word), n.zh, n.zh_hant FROM lookup l
             JOIN proper p ON p.id = l.id
             JOIN proper_names n ON n.proper_id = p.id AND n.idx = 1
             WHERE l.layer = 'proper' AND l.key >= ?1 AND l.key < ?2
             ORDER BY l.key, p.id LIMIT 4",
            [&word, &end],
        )?;
    }
    Ok(())
}

fn related_entries(
    db: &Connection,
    sql: &str,
    params: impl rusqlite::Params,
) -> rusqlite::Result<Vec<RelatedEntry>> {
    let mut statement = db.prepare_cached(sql)?;
    let rows = statement.query_map(params, RelatedEntry::read)?;
    rows.collect()
}

fn load_examples_and_relations(
    db: &Connection,
    id: &str,
    sense: &mut Sense,
) -> rusqlite::Result<()> {
    let mut examples =
        db.prepare_cached("SELECT en, zh, zh_hant FROM examples WHERE sense_id = ?1 ORDER BY idx")?;
    let rows = examples.query_map([id], |row| {
        Ok(Example {
            en: row.get(0)?,
            zh: row.get(1)?,
            zh_hant: row.get(2)?,
        })
    })?;
    sense.examples = rows.collect::<rusqlite::Result<_>>()?;

    let mut relations = db.prepare_cached(
        "SELECT type, related FROM sense_relations WHERE sense_id = ?1 ORDER BY idx",
    )?;
    let mut rows = relations.query([id])?;
    while let Some(row) = rows.next()? {
        match row.get::<_, String>(0)?.as_str() {
            "synonym" => sense.synonyms.push(row.get(1)?),
            "antonym" => sense.antonyms.push(row.get(1)?),
            _ => {}
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{lookup, reverse_lookup, search};
    use serde_json::Value;

    #[test]
    fn bundled_dictionary_supports_word_phrase_and_reverse_lookup() {
        let suggestions: Vec<String> = serde_json::from_str(&search("softw").unwrap()).unwrap();
        assert!(suggestions.iter().any(|word| word == "software"));

        let words: Vec<Value> = serde_json::from_str(&lookup("software").unwrap()).unwrap();
        assert!(words.iter().any(|word| word["word"] == "software"));
        assert!(lookup("looked after").unwrap().contains("to take care of"));

        let results: Vec<Value> = serde_json::from_str(&reverse_lookup("軟體").unwrap()).unwrap();
        assert!(results.iter().any(|result| result["query"] == "software"));
    }
}
