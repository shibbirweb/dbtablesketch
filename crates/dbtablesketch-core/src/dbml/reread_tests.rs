//! An edit read by itself gives what a reading of the whole text gives (CM-03.6).

use super::diagnostics::{Diagnostic, Severity, diagnose};
use super::mapping::map_to_schema;
use super::parser::parse;
use super::round_trip_tests::SchemaMaker;
use super::syntax_tests::fixture_texts;
use super::{KnownText, keep_known_objects, write_dbml};
use crate::model::{Dialect, Id, SchemaSection};

const SHOP: &str = "\
// The shop 🛒
Project shop {
  owner: 'me'
}

Enum status {
  paid
}

Table customers as C [headercolor: #fff] {
  id int [pk]
  name text // on the bill
  state status
}

// What they buy
Table orders {
  id int [pk]
  customer_id int [ref: > customers.id]
  total int [colour: 1]

  Indexes {
    total
  }
}
Table empty {
}

Ref: orders.total > C.id
Note hello {
  'Hello'
}
";

/// A text read as a whole over what was known before it.
struct WholeReading {
    schema: SchemaSection,
    diagnostics: Vec<Diagnostic>,
    known_text: Option<KnownText>,
}

/// Ids that count up: `new-1`, `new-2`.
fn counting_ids(prefix: &str) -> impl FnMut() -> Id {
    let mut count = 0;
    move || {
        count += 1;
        format!("{prefix}-{count}")
    }
}

fn read_whole(text: &str, known: &SchemaSection, id_prefix: &str) -> WholeReading {
    let dialect = Dialect::Mysql;
    let parsed = parse(text);
    let mapped = map_to_schema(&parsed, dialect);
    let diagnostics = diagnose(text, &parsed, &mapped, dialect);
    let has_problems = !mapped.problems.is_empty();
    WholeReading {
        known_text: KnownText::new(text, dialect, &parsed, has_problems, &diagnostics),
        schema: keep_known_objects(mapped.schema, known, &mut counting_ids(id_prefix)),
        diagnostics,
    }
}

/// The first reading of a text, its ids unlike those of a later one.
fn read_first(text: &str) -> WholeReading {
    let nothing = map_to_schema(&parse(""), Dialect::Mysql).schema;
    read_whole(text, &nothing, "old")
}

/// Reads `text` after `known` by itself, checks it against a reading of the whole text and gives
/// whether it was read by itself. What is new in it gets ids that start with `name`.
fn check_edit(known: &mut WholeReading, text: &str, name: &str) -> bool {
    let whole = read_whole(text, &known.schema, name);
    let has_error = |found: &Diagnostic| found.severity == Severity::Error;
    let reread = known.known_text.as_mut().and_then(|known_text| {
        known_text.reread(text, Dialect::Mysql, &known.schema, &mut counting_ids(name))
    });
    let Some(reread) = reread else {
        // A text with errors changes nothing, and the next one is compared with the last good one.
        if !whole.diagnostics.iter().any(has_error) {
            *known = whole;
        }
        return false;
    };
    let mut schema = known.schema.clone();
    let is_changed = reread.changed_table.is_some();
    if let Some((place, table)) = reread.changed_table {
        schema.tables[place] = table;
    }
    assert_eq!(is_changed, schema != known.schema, "{name}");
    assert!(
        schema == whole.schema,
        "{name}\n{text}\nread:\n{:?}\nwhole:\n{:?}",
        schema.tables,
        whole.schema.tables
    );
    assert_eq!(reread.diagnostics, whole.diagnostics, "{name}\n{text}");
    known.schema = schema;
    known.diagnostics = reread.diagnostics;
    true
}

// AC: CM-03.6
#[test]
fn an_edit_of_one_table_or_of_a_comment_is_read_by_itself() {
    let edits = [
        ("name text", "name varchar(40) [not null]"),
        ("name text", "full_name text"),
        ("name text", "name text\n  email text [unique, note: '🛒']"),
        ("  name text // on the bill\n", ""),
        ("on the bill", "on the 🛒"),
        ("state status", "state status [default: 'paid', color: 2]"),
        ("state status", "state other_status"),
        ("[headercolor: #fff]", "[headercolor: #000, note: 'x']"),
        ("Table customers as C", "Table \"customers\" as \"C\""),
        ("total int [colour: 1]", "total int"),
        (
            "total int [colour: 1]",
            "  total   int  [colour: 1, size: 1]",
        ),
        (
            "    total\n",
            "    total [unique, name: 'a']\n    (id, total)\n",
        ),
        ("// What they buy", "// What they 🛒 buy\n// and when"),
        ("// What they buy\n", ""),
        ("Table empty {\n}", "Table empty {\n  id int\n}"),
        ("}\nTable empty", "}\n\n\n// Nothing\nTable empty"),
        ("}\nTable empty", "} // the end\nTable empty"),
        ("\n\nRef:", "\n\n/* All\n  of it */\n\nRef:"),
        (
            "  customer_id int [ref: > customers.id]\n",
            "  customer_id int [ref: > customers.id, null]\n",
        ),
    ];
    for (old, new) in edits {
        assert_eq!(SHOP.matches(old).count(), 1, "{old}");
        let text = SHOP.replace(old, new);
        for (before, after) in [(SHOP, text.as_str()), (&text, SHOP)] {
            for is_windows in [false, true] {
                let line_ends = |text: &str| match is_windows {
                    true => text.replace('\n', "\r\n"),
                    false => text.to_owned(),
                };
                let mut known = read_first(&line_ends(before));
                assert!(
                    check_edit(&mut known, &line_ends(after), new),
                    "{old}: {new}"
                );
                check_edit(&mut known, &line_ends(before), new);
            }
        }
    }
}

#[test]
fn an_edit_that_others_depend_on_takes_the_whole_text() {
    let edits = [
        // Names that others use, or that change what others mean.
        ("Table customers", "Table clients"),
        (" as C", ""),
        ("  id int [pk]\n  name", "  key int [pk]\n  name"),
        ("  total int [colour: 1]\n", ""),
        ("[ref: > customers.id]", "[ref: - customers.id]"),
        ("[ref: > customers.id]", ""),
        // Other blocks, and more than one.
        ("  paid", "  paid\n  sent"),
        ("'Hello'", "'Bye'"),
        ("owner", "author"),
        ("Table empty {\n}", ""),
        ("Table empty {\n}", "Table empty {\n}\nTable more {\n}"),
        ("}\nTable empty {\n}", "  Table empty {\n}"),
        ("Ref: orders", "// Ref: orders"),
        (
            "int [pk]\n  customer_id",
            "int [pk]\n}\nTable b {\n  customer_id",
        ),
        // Mistakes.
        ("name text", "name"),
        ("name text", "id text"),
        ("name text", "name text [note: 'x]"),
        ("// What they buy", "/* What they buy"),
        ("    total\n", "    totals\n"),
    ];
    for (old, new) in edits {
        assert_eq!(SHOP.matches(old).count(), 1, "{old}");
        let mut known = read_first(SHOP);
        let text = SHOP.replace(old, new);
        assert!(!check_edit(&mut known, &text, new), "{old}: {new}");
        // What was typed next is still compared with a text that was read.
        check_edit(&mut known, SHOP, new);
        check_edit(&mut known, &SHOP.replace("on the bill", "x"), new);
    }
}

/// What gets typed: pieces that begin, end and break every construct.
const TYPED: &[&str] = &[
    "a",
    " ",
    "\n",
    "\n\n",
    "}",
    "{",
    "]",
    "[",
    "'",
    "'''",
    "`",
    "//",
    "/*",
    "*/",
    "\"",
    ",",
    ":",
    "1",
    " int",
    "\n  b int",
    "\nid text",
    "[pk]",
    "[unique]",
    "[note: 'n']",
    "[ref: > t.id]",
    "[odd: 1]",
    "// c\n",
    "Table t {\n}",
    "\nTable t {\n  id int\n}\n",
    "\r\n",
    "\r",
    "\\",
    "🛒",
    "\u{feff}",
    "---\n",
    "Ref",
    "as x",
    "Note: 'x'\n",
    "indexes { id }",
];

/// How many edits each text gets: `DBML_REREAD_STEPS=1000` tries more.
fn step_count() -> usize {
    let written = std::env::var("DBML_REREAD_STEPS").ok();
    written.and_then(|count| count.parse().ok()).unwrap_or(60)
}

// AC: CM-03.6
#[test]
fn any_row_of_edits_reads_as_the_whole_text_does() {
    let mut maker = SchemaMaker {
        random_state: 20_261_225,
        made_count: 0,
    };
    let mut texts: Vec<String> = fixture_texts().into_iter().map(|(_, text)| text).collect();
    texts.push(SHOP.to_owned());
    texts.extend((0..40).map(|_| write_dbml(&maker.schema())));
    let mut alone_count = 0;
    for (number, first_text) in texts.iter().enumerate() {
        let mut known = read_first(first_text);
        let mut good_text = first_text.clone();
        let mut text = first_text.clone();
        for step in 0..step_count() {
            // A place between two characters, often the end of a word or a line.
            let mut place = maker.below(text.len() + 1);
            if maker.flag() {
                place = text[..]
                    .bytes()
                    .skip(place)
                    .take_while(|byte| *byte != b'\n')
                    .count()
                    + place;
            }
            while !text.is_char_boundary(place) {
                place -= 1;
            }
            let mut end = (place + maker.below(4) * maker.below(6)).min(text.len());
            while !text.is_char_boundary(end) {
                end += 1;
            }
            let insert = if maker.below(4) == 0 {
                ""
            } else {
                TYPED[maker.below(TYPED.len())]
            };
            text.replace_range(place..end, insert);
            let name = format!("text {number}, step {step}");
            alone_count += usize::from(check_edit(&mut known, &text, &name));
            let whole = parse(&text);
            let mapped = map_to_schema(&whole, Dialect::Mysql);
            let found = diagnose(&text, &whole, &mapped, Dialect::Mysql);
            if found.iter().all(|one| one.severity == Severity::Notice) {
                good_text.clone_from(&text);
            } else if maker.flag() {
                // Mistakes are taken back now and then, or nothing would ever be right again.
                text.clone_from(&good_text);
            }
        }
    }
    assert!(alone_count > 500, "{alone_count} edits read by themselves");
}
