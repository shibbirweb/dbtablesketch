//! The native side of `time-import.ts`: runs the same `import_sql` the WebAssembly builds export,
//! timed the same way, and prints one JSON line.
//!
//! - `native-timing <dump path> <dialect> <warm-up runs> <timed runs>`: prints
//!   `{"summary": ..., "median": ms, "slowest": ms}` (with 0 timed runs, only the summary).
//! - `native-timing --generated <bytes> <output path>`: writes spike #306's generated dump, so the
//!   timing script can check its TypeScript port byte for byte.

use std::env;
use std::fs;
use std::time::Instant;

use import_module::import_sql;

fn main() {
    let arguments: Vec<String> = env::args().skip(1).collect();
    if arguments.first().map(String::as_str) == Some("--generated") {
        let bytes: usize = arguments[1].parse().expect("a byte count");
        let (text, _) = generate_sql(bytes);
        fs::write(&arguments[2], text).expect("the generated dump can be written");
        return;
    }
    let [dump_path, dialect_name, warm_up_runs, timed_runs] = arguments.as_slice() else {
        panic!("usage: native-timing <dump path> <dialect> <warm-up runs> <timed runs>");
    };
    let text = fs::read_to_string(dump_path).expect("the dump can be read");
    let warm_up_runs: usize = warm_up_runs.parse().expect("a run count");
    let timed_runs: usize = timed_runs.parse().expect("a run count");

    let summary = import_sql(&text, dialect_name);
    let mut milliseconds = Vec::new();
    for run in 0..warm_up_runs + timed_runs {
        let started = Instant::now();
        let result = import_sql(&text, dialect_name);
        let elapsed = started.elapsed().as_secs_f64() * 1000.0;
        std::hint::black_box(&result);
        if run >= warm_up_runs {
            milliseconds.push(elapsed);
        }
    }
    milliseconds.sort_by(f64::total_cmp);
    let median = milliseconds.get(milliseconds.len() / 2).copied();
    let slowest = milliseconds.last().copied();
    println!(
        "{{\"summary\": {summary}, \"median\": {}, \"slowest\": {}}}",
        median.map_or(String::from("null"), |value| value.to_string()),
        slowest.map_or(String::from("null"), |value| value.to_string()),
    );
}

// From here on copied from spikes/sqlparser-coverage/src/speed.rs on
// origin/spike/sqlparser-coverage (spike #306, commit 88494fc), unchanged.

const COLUMNS_PER_TABLE: usize = 30;

/// The type and default of each generated column after `id`, in turn.
const COLUMN_SHAPES: [(&str, Option<&str>); 10] = [
    ("integer", Some("0")),
    ("bigint", None),
    ("varchar(120)", Some("'unknown'")),
    ("text", None),
    ("boolean", Some("false")),
    ("numeric(12,2)", Some("0")),
    ("timestamp with time zone", Some("now()")),
    ("date", None),
    ("jsonb", None),
    ("uuid", None),
];

fn table_name(table_number: usize) -> String {
    format!("import_table_{table_number:04}")
}

/// A port of `generateSql` in `apps/web/tests/performance/import-speed.spec.ts`: a PostgreSQL
/// file of at least `bytes`, tables `import_table_0001`, ... of 30 columns each, each with an
/// index, a foreign key to the table before and a comment on every fifth column. Returns the text
/// and the table count.
pub fn generate_sql(bytes: usize) -> (String, usize) {
    let mut table_texts: Vec<String> = Vec::new();
    let mut length = 0;
    let mut generated_tables = 0;
    while length < bytes {
        generated_tables += 1;
        let name = table_name(generated_tables);
        let mut column_lines = vec![String::from("  id bigserial PRIMARY KEY")];
        let mut comments: Vec<String> = Vec::new();
        if generated_tables > 1 {
            column_lines.push(format!(
                "  previous_id bigint NOT NULL REFERENCES {} (id)",
                table_name(generated_tables - 1)
            ));
        }
        let first_column_number = column_lines.len() + 1;
        for column_number in first_column_number..=COLUMNS_PER_TABLE {
            let (column_type, default_value) = COLUMN_SHAPES[column_number % COLUMN_SHAPES.len()];
            let column_name = format!("column_{column_number:02}");
            let is_required = column_number % 3 == 0;
            let required_clause = if is_required { " NOT NULL" } else { "" };
            let default_clause = default_value
                .map(|value| format!(" DEFAULT {value}"))
                .unwrap_or_default();
            column_lines.push(format!(
                "  {column_name} {column_type}{required_clause}{default_clause}"
            ));
            if column_number % 5 == 0 {
                comments.push(format!(
                    "COMMENT ON COLUMN {name}.{column_name} IS 'Column {column_number} of table {generated_tables}';"
                ));
            }
        }
        let mut parts = vec![
            format!("CREATE TABLE {name} (\n{}\n);", column_lines.join(",\n")),
            format!("CREATE INDEX {name}_column_03_index ON {name} (column_03);"),
        ];
        parts.extend(comments);
        parts.push(String::new());
        let table_text = parts.join("\n");
        length += table_text.len() + 1;
        table_texts.push(table_text);
    }
    (table_texts.join("\n"), generated_tables)
}
