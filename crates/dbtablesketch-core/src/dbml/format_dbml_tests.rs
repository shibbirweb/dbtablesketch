//! The formatter over every fixture and over texts whose white space was thrown about (CM-08.1).

use rowan::TextRange;

use super::diagnostics::diagnose;
use super::edits::replaced;
use super::format_dbml;
use super::lexer::lex;
use super::mapping::{MappedText, map_to_schema};
use super::mapping_tests::fixtures_folder;
use super::parser::parse;
use super::round_trip_tests::{SchemaMaker, schema_in_json};
use super::syntax_kind::SyntaxKind;
use super::syntax_tests::fixture_texts;
use super::write_dbml;
use crate::model::Dialect;

fn formatted(text: &str) -> String {
    replaced(text, 0..text.len(), &format_dbml(text, &parse(text)))
}

/// Every token but white space.
fn tokens_of(text: &str) -> Vec<(SyntaxKind, &str)> {
    let tokens = lex(text).into_iter();
    let tokens = tokens.filter(|token| {
        !matches!(token.kind, SyntaxKind::Whitespace | SyntaxKind::Newline)
            && token.text != "\u{feff}"
    });
    tokens.map(|token| (token.kind, token.text)).collect()
}

/// What a text says, with the places of its problems left out.
fn reading_of(text: &str) -> (MappedText, Vec<String>) {
    let parsed = parse(text);
    let mut mapped = map_to_schema(&parsed, Dialect::Postgresql);
    // A sentence can name a line, which an empty line taken out changes.
    let messages = diagnose(text, &parsed, &mapped, Dialect::Postgresql)
        .into_iter()
        .map(|found| found.message.split(" on line ").next().map(str::to_owned))
        .map(Option::unwrap_or_default)
        .collect();
    mapped.problems.clear();
    for relationship in &mut mapped.outside_relationships {
        relationship.table_range = TextRange::default();
    }
    (mapped, messages)
}

/// Formats a text without a mistake in its grammar and checks what holds for every one.
fn check(name: &str, text: &str) -> String {
    let once = formatted(text);
    assert_eq!(tokens_of(&once), tokens_of(text), "{name}: the tokens");
    assert_eq!(parse(&once).problems, [], "{name}: the grammar\n{once}");
    assert!(reading_of(&once) == reading_of(text), "{name}\n{once}");
    assert_eq!(formatted(&once), once, "{name}: formatted twice");
    once
}

/// A text with other white space and the same reading: every gap of a line made wider or narrower
/// and every line indented by chance.
fn thrown_about(text: &str, seed: u64) -> String {
    let mut number = seed;
    let mut next = |limit: u64| {
        number = number
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (number >> 33) % limit
    };
    let mut changed = String::new();
    for token in lex(text) {
        match token.kind {
            SyntaxKind::Newline => {
                changed.push_str(["\n", " \n", "\t\n", "\n"][next(4) as usize]);
                changed.push_str(["", " ", "\t", "     "][next(4) as usize]);
            }
            SyntaxKind::Whitespace => {
                changed.push_str([" ", "  ", "\t", " \t "][next(4) as usize]);
            }
            _ => changed.push_str(token.text),
        }
    }
    changed
}

// AC: CM-08.1
#[test]
fn every_fixture_reads_the_same_formatted_and_twice_is_once() {
    let mut formatted_count = 0;
    for (path, text) in fixture_texts() {
        if !parse(&text).problems.is_empty() {
            continue;
        }
        formatted_count += 1;
        let once = check(&path, &text);
        for seed in 0..8 {
            let thrown = thrown_about(&text, seed);
            if !parse(&thrown).problems.is_empty() {
                continue;
            }
            check(&format!("{path}, seed {seed}"), &thrown);
        }
        let windows = text.replace("\r\n", "\n").replace('\n', "\r\n");
        let of_windows = check(&format!("{path} of Windows"), &windows);
        assert_eq!(
            of_windows.replace("\r\n", "\n").lines().count(),
            once.lines().count(),
            "{path}"
        );
    }
    assert!(formatted_count > 60, "{formatted_count} fixtures");
}

// AC: CM-08.1
#[test]
fn the_writers_text_stays_as_it_is() {
    let every_branch = include_str!("every-branch-schema.dbml");
    assert_eq!(formatted(every_branch), every_branch);
    let documents = std::fs::read_dir(fixtures_folder().join("documents")).expect("the documents");
    for entry in documents {
        let path = entry.expect("a document").path();
        let document = std::fs::read_to_string(&path).expect("a UTF-8 document");
        let text = write_dbml(&schema_in_json(&document));
        assert_eq!(formatted(&text), text, "{}", path.display());
    }
    let mut maker = SchemaMaker {
        random_state: 20_261_224,
        made_count: 0,
    };
    for position in 0..200 {
        let text = write_dbml(&maker.schema());
        assert_eq!(parse(&text).problems, [], "schema {position}");
        assert_eq!(formatted(&text), text, "schema {position}");
    }
}

// AC: CM-08.1
#[test]
fn lays_a_text_out_as_the_writer_does() {
    let text = "

// The shop
Table   customers  as C[ headercolor:#fff ]
{


    id int[pk,increment]   // the key
  name   varchar( 40 )  [ not  null , default : 'a  b',
      note:
      'Two   spaces' ]
\ttags text [ ] [ ref : <> tags . id ]
 kind enum('a','b  c')


  indexes{ ( id , name[desc] )[unique] }
  Note :'''
     Kept
       as it is
  '''


  }
Enum e{a
b[note:'B']}
Ref  owner :orders.( a,b )?>customers.(id ,name)[ delete : set   null ]
/* two
     lines */
TableGroup g { orders
  customers }
Records customers ( id,name ){
1,- 2
,`now()`,
}";
    let expected = "\
// The shop
Table customers as C [headercolor: #fff] {
  id int [pk, increment] // the key
  name varchar(40) [not null, default: 'a  b',
    note:
    'Two   spaces']
  tags text[] [ref: <> tags.id]
  kind enum('a', 'b  c')

  indexes {
    (id, name [desc]) [unique]
  }
  Note: '''
     Kept
       as it is
  '''
}
Enum e {
  a
  b [note: 'B']
}
Ref owner: orders.(a, b) ?> customers.(id, name) [delete: set null]
/* two
     lines */
TableGroup g {
  orders
  customers
}
Records customers(id, name) {
  1, -2
  , `now()`,
}
";
    assert_eq!(check("the shop", text), expected);
}

// AC: CM-08.1
#[test]
fn a_block_not_read_yet_keeps_the_spaces_in_its_lines() {
    let text = "---
title:   'x'
  deep:  1
---
TablePartial   base{
      id   int   [pk]


    }
DiagramView v {
 Tables { *
 }
 }
";
    let expected = "---
title:   'x'
  deep:  1
---
TablePartial   base{
  id   int   [pk]
}
DiagramView v {
  Tables { *
  }
}
";
    assert_eq!(check("later blocks", text), expected);
}

// AC: CM-08.1
#[test]
fn what_the_spaces_mean_stays() {
    // An argument of a type is what stands between its commas.
    for column_type in ["t( 255  CHAR )", "t(f( a,b ), c)", "t(a /* b */  c)"] {
        check(column_type, &format!("Table a {{\n x   {column_type}\n}}"));
    }
    // On a line of its own `ref:` would begin a block.
    let text = "Table a { ref: x\n  id int }";
    let kept = formatted(text);
    assert_eq!(parse(text).problems, []);
    assert_eq!(kept, text);
    assert_eq!(formatted(""), "");
    assert_eq!(formatted(" \n\n "), "");
    assert_eq!(formatted("\u{feff}\n Table a {}"), "\u{feff}Table a {\n}\n");
    assert_eq!(
        formatted("// a\r\n\r\n\r\n\r\n// b"),
        "// a\r\n\r\n// b\r\n"
    );
}

// AC: CM-08.1
#[test]
fn the_writers_text_of_a_table_without_columns_stays_as_it_is() {
    let text = "Table drafts {\n  Note: 'Columns still to come'\n}\n";
    let mapped = map_to_schema(&parse(text), Dialect::Postgresql);
    let written = write_dbml(&mapped.schema);
    assert_eq!(written, text);
    assert_eq!(formatted(&written), written);
}
