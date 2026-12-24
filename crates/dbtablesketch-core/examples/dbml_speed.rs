//! How long the DBML reader takes for a large text, step by step (CM-03.6 describes the text), and
//! how long the text takes to follow a change of the diagram:
//!
//! ```text
//! cargo run --release -p dbtablesketch-core --example dbml_speed
//! ```

use std::fmt::Write;
use std::hint::black_box;
use std::time::Instant;

use dbtablesketch_core::dbml::{
    ProjectDetails, ReadText, diagnose, follow_schema, keep_known_objects, map_to_schema, parse,
};
use dbtablesketch_core::model::{Dialect, SchemaSection};

const TABLE_COUNT: usize = 2_000;
const RUN_COUNT: usize = 20;

/// 2,000 tables of 11 columns with indexes and a note each, two relationships per table, groups
/// and sticky notes.
fn large_text() -> String {
    let mut text = String::from("Enum order_status {\n  pending\n  shipped [note: 'Sent']\n}\n\n");
    for table in 0..TABLE_COUNT {
        write!(
            text,
            "// Records of kind {table}
Table table_{table} [headercolor: #3b82f6] {{
  id bigint [pk, increment, not null]
  parent_id bigint [null]
  owner_id bigint [not null]
  name varchar(255) [not null]
  email varchar(255) [unique, not null]
  status order_status [not null, default: 'pending']
  total decimal(10, 2) [default: 0, check: `total >= 0`]
  is_active boolean [default: true]
  details text [null]
  created_at timestamp [not null, default: `now()`]
  updated_at timestamp [null]

  Indexes {{
    (owner_id, created_at) [unique]
    status [type: btree]
  }}

  Note: 'Records of kind {table}'
}}

"
        )
        .expect("a text in memory takes every write");
    }
    for table in 0..TABLE_COUNT {
        let (parent, owner) = (table / 2, (table * 7 + 1) % TABLE_COUNT);
        writeln!(
            text,
            "Ref: table_{table}.parent_id > table_{parent}.id [delete: cascade]\n\
             Ref table_{table}_owner: table_{table}.owner_id > table_{owner}.id"
        )
        .expect("a text in memory takes every write");
    }
    for group in 0..TABLE_COUNT / 20 {
        writeln!(text, "\nTableGroup group_{group} [color: #16a34a] {{").expect("a write");
        for table in group * 20..(group + 1) * 20 {
            writeln!(text, "  table_{table}").expect("a write");
        }
        writeln!(
            text,
            "}}\n\nNote note_{group} {{\n  'About group {group}'\n}}"
        )
        .expect("a write");
    }
    text
}

/// Prints the median and the fastest time of a step, since other work on the computer only makes a
/// run slower, and gives what it made last.
fn measure<Made>(step: &str, mut run: impl FnMut() -> Made) -> Made {
    let mut milliseconds = Vec::with_capacity(RUN_COUNT);
    let mut made = None;
    for _ in 0..RUN_COUNT {
        // What the last run made is dropped before the clock starts.
        drop(made.take());
        let start = Instant::now();
        made = Some(black_box(run()));
        milliseconds.push(start.elapsed().as_secs_f64() * 1_000.0);
    }
    milliseconds.sort_by(f64::total_cmp);
    println!(
        "{step:<12} {:>8.2} ms, fastest {:>8.2} ms",
        milliseconds[RUN_COUNT / 2],
        milliseconds[0]
    );
    made.expect("the step ran")
}

fn main() {
    let text = large_text();
    println!(
        "{TABLE_COUNT} tables, {} bytes, median and fastest of {RUN_COUNT} runs",
        text.len()
    );
    let dialect = Dialect::Postgresql;
    let mut id_count = 0;
    let mut new_id = || {
        id_count += 1;
        format!("0189abcd-ef01-7fff-bfff-{id_count:012}")
    };
    let nothing = map_to_schema(&parse(""), dialect).schema;
    let previous: SchemaSection = keep_known_objects(
        map_to_schema(&parse(&text), dialect).schema,
        &nothing,
        &mut new_id,
    );

    let parsed = measure("tree", || parse(&text));
    let mapped = measure("mapping", || map_to_schema(&parsed, dialect));
    let diagnostics = measure("diagnostics", || diagnose(&text, &parsed, &mapped, dialect));
    assert_eq!(diagnostics, [], "the text has nothing wrong");
    // Matching takes the schema for itself, so every run gets a copy made before the clock starts.
    let mut copies = vec![mapped.schema; RUN_COUNT];
    let kept = measure("matching", || {
        let schema = copies.pop().expect("a copy for each run");
        keep_known_objects(schema, &previous, &mut new_id)
    });
    assert!(kept == previous, "an unchanged text changes nothing");
    measure("all", || {
        let parsed = parse(&text);
        let mapped = map_to_schema(&parsed, dialect);
        let diagnostics = diagnose(&text, &parsed, &mapped, dialect);
        (
            diagnostics,
            keep_known_objects(mapped.schema, &previous, &mut new_id),
        )
    });
    // A table named in several places and a column's type, each with the text read before and after.
    let mut renamed = previous.clone();
    renamed.tables[7].name = "renamed".to_owned();
    let mut retyped = previous.clone();
    retyped.tables[1_000].columns[8].nullable = false;
    for (step, schema) in [("rename", renamed), ("one setting", retyped)] {
        let followed = measure(step, || {
            let read = ReadText::new(text.clone(), dialect, &previous, &mut new_id);
            follow_schema(
                read,
                &schema,
                &ProjectDetails::default(),
                dialect,
                &mut new_id,
            )
        });
        let followed = followed.expect("a text that can be edited");
        assert_eq!(followed.rewritten_objects, 0);
        assert!(!followed.is_written_again);
    }
}
