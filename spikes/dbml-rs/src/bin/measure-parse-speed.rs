//! Part 2 of the dbml-rs spike (#308): times `dbml-rs` on generated DBML of 500, 1,000 and 2,000
//! tables.
//!
//!     cargo run --release --bin measure-parse-speed -- <output folder>
//!
//! Writes `generated-<count>-tables.dbml` into the output folder (for the WebAssembly timing in
//! Bun) and prints a markdown table: bytes, lines, the median of 10 timed runs (after 2 warm-up
//! runs) of `parse_dbml_unchecked` (the grammar) and of `parse_dbml` (grammar plus checker).
//!
//! The generated DBML follows our writer's shape (`write_dbml.rs`: a Project, enums, tables with
//! about 10 columns, settings, indexes and notes, `Ref` lines, groups, sticky notes), with only
//! the forms `dbml-rs` reads (part 1, Coverage): `decimal(12,2)` without the space, no escapes,
//! no exponent numbers, nameless sticky notes.

use std::fmt::Write as _;
use std::fs;
use std::path::PathBuf;
use std::time::{Duration, Instant};

use dbml_rs::{parse_dbml, parse_dbml_unchecked};

const TABLE_COUNTS: [usize; 3] = [500, 1_000, 2_000];
const WARM_UP_RUNS: usize = 2;
const TIMED_RUNS: usize = 10;
const TABLES_PER_GROUP: usize = 50;
const TABLES_PER_STICKY_NOTE: usize = 100;

fn main() {
    let output_folder = std::env::args()
        .nth(1)
        .map(PathBuf::from)
        .expect("usage: measure-parse-speed <output folder>");
    fs::create_dir_all(&output_folder).expect("create the output folder");

    println!("| Tables | Bytes | Lines | Tables read | Grammar median ms | Grammar min to max ms | Grammar plus checker median ms | Grammar plus checker min to max ms |");
    println!("|---:|---:|---:|---:|---:|---:|---:|---:|");
    for table_count in TABLE_COUNTS {
        let source = generate_dbml(table_count);
        let file_path = output_folder.join(format!("generated-{table_count}-tables.dbml"));
        fs::write(&file_path, &source).expect("write the generated DBML");

        let schema = parse_dbml(&source).unwrap_or_else(|error| {
            panic!("generated DBML of {table_count} tables does not pass parse_dbml: {error}")
        });
        let tables_read = schema.tables().len();

        let grammar_times = time_runs(|| {
            parse_dbml_unchecked(&source).expect("grammar parse");
        });
        let checked_times = time_runs(|| {
            parse_dbml(&source).expect("checked parse");
        });
        println!(
            "| {table_count} | {} | {} | {tables_read} | {} | {} | {} | {} |",
            source.len(),
            source.lines().count(),
            format_milliseconds(median(&grammar_times)),
            format_range(&grammar_times),
            format_milliseconds(median(&checked_times)),
            format_range(&checked_times),
        );
    }
}

fn time_runs(mut parse_once: impl FnMut()) -> Vec<Duration> {
    for _ in 0..WARM_UP_RUNS {
        parse_once();
    }
    (0..TIMED_RUNS)
        .map(|_| {
            let started = Instant::now();
            parse_once();
            started.elapsed()
        })
        .collect()
}

fn median(durations: &[Duration]) -> Duration {
    let mut sorted = durations.to_vec();
    sorted.sort();
    let middle = sorted.len() / 2;
    if sorted.len() % 2 == 0 {
        (sorted[middle - 1] + sorted[middle]) / 2
    } else {
        sorted[middle]
    }
}

fn format_milliseconds(duration: Duration) -> String {
    format!("{:.2}", duration.as_secs_f64() * 1000.0)
}

fn format_range(durations: &[Duration]) -> String {
    let shortest = durations.iter().min().copied().unwrap_or_default();
    let longest = durations.iter().max().copied().unwrap_or_default();
    format!(
        "{} to {}",
        format_milliseconds(shortest),
        format_milliseconds(longest)
    )
}

fn table_name(table_number: usize) -> String {
    format!("table_{table_number:05}")
}

/// DBML for `table_count` tables in our writer's shape.
fn generate_dbml(table_count: usize) -> String {
    let mut dbml = String::new();
    dbml.push_str("Project generated_schema {\n  database_type: 'PostgreSQL'\n  Note: 'Generated for the dbml-rs spike'\n}\n\n");
    dbml.push_str("Enum order_status {\n  pending\n  paid [note: 'Paid in full']\n  shipped\n  cancelled\n}\n\n");

    for table_number in 1..=table_count {
        write_table(&mut dbml, table_number);
    }

    for table_number in 2..=table_count {
        let owner_number = table_number / 2;
        writeln!(
            dbml,
            "Ref {}_owner: {}.owner_id > {}.id [delete: cascade, update: no action]",
            table_name(table_number),
            table_name(table_number),
            table_name(owner_number)
        )
        .unwrap();
    }
    dbml.push('\n');

    for (group_index, group_start) in (1..=table_count).step_by(TABLES_PER_GROUP).enumerate() {
        writeln!(dbml, "TableGroup group_{:03} [color: #2f855a] {{", group_index + 1).unwrap();
        let group_end = (group_start + TABLES_PER_GROUP - 1).min(table_count);
        for table_number in group_start..=group_end {
            writeln!(dbml, "  {}", table_name(table_number)).unwrap();
        }
        writeln!(dbml, "  Note: 'Group {}'\n}}\n", group_index + 1).unwrap();
    }

    for note_index in 0..table_count / TABLES_PER_STICKY_NOTE {
        writeln!(
            dbml,
            "Note {{\n  'Sticky note {} about the tables around it'\n}}\n",
            note_index + 1
        )
        .unwrap();
    }
    dbml
}

fn write_table(dbml: &mut String, table_number: usize) {
    let name = table_name(table_number);
    writeln!(dbml, "// {name}: generated table {table_number}").unwrap();
    writeln!(dbml, "Table {name} [headercolor: #3498db] {{").unwrap();
    dbml.push_str("  id bigint [pk, increment]\n");
    dbml.push_str("  name varchar(255) [not null, note: 'The display name']\n");
    dbml.push_str("  email varchar(255) [unique]\n");
    dbml.push_str("  status order_status [not null]\n");
    dbml.push_str("  price decimal(12,2) [default: 0]\n");
    dbml.push_str("  quantity int [not null, default: 1]\n");
    dbml.push_str("  is_active boolean [default: true]\n");
    dbml.push_str("  created_at timestamp [default: `now()`]\n");
    if table_number > 1 {
        writeln!(
            dbml,
            "  parent_id bigint [ref: > {}.id]",
            table_name(table_number - 1)
        )
        .unwrap();
    } else {
        dbml.push_str("  parent_id bigint\n");
    }
    dbml.push_str("  owner_id bigint\n");
    dbml.push_str("  description text\n");
    dbml.push_str("\n  Indexes {\n");
    writeln!(dbml, "    (name, email) [unique, name: '{name}_name_email']").unwrap();
    dbml.push_str("    created_at\n");
    dbml.push_str("  }\n\n");
    writeln!(dbml, "  Note: 'Table number {table_number}'").unwrap();
    dbml.push_str("}\n\n");
}
