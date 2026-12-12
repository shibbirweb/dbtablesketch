//! Part 3: how long sqlparser-rs takes to read each dump and a generated 1 MiB dump (the PF-03.1
//! budget is a 1 MiB import under 1 s). Each dump is timed as split + parse every statement +
//! `extraction::extract` together, and each step apart: 2 warm-up runs, then 15 timed runs,
//! reported as the median and the slowest. Writes `results/speed.md` and prints it.

use std::fmt::Write as _;
use std::fs;
use std::path::Path;
use std::time::Instant;

use sqlparser::ast::Statement;
use sqlparser::dialect::{Dialect, PostgreSqlDialect};

use crate::extraction;
use crate::fixtures::FIXTURES;
use crate::parse_statement;
use crate::statement_splitter::split_statements;

const WARM_UP_RUNS: usize = 2;
const TIMED_RUNS: usize = 15;
const GENERATED_BYTES: usize = 1024 * 1024;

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

/// The median and the slowest of the timed runs, in milliseconds.
struct Timing {
    median: f64,
    slowest: f64,
}

fn timing(mut milliseconds: Vec<f64>) -> Timing {
    milliseconds.sort_by(f64::total_cmp);
    Timing {
        median: milliseconds[milliseconds.len() / 2],
        slowest: *milliseconds.last().expect("at least one timed run"),
    }
}

struct DumpSpeed {
    name: String,
    bytes: usize,
    statement_count: usize,
    split: Timing,
    parse: Timing,
    extract: Timing,
    total: Timing,
}

fn elapsed_milliseconds(started: Instant) -> f64 {
    started.elapsed().as_secs_f64() * 1000.0
}

fn parse_all(dialect: &dyn Dialect, text: &str, is_mysql: bool) -> (usize, Vec<Statement>) {
    let split = split_statements(text, dialect, is_mysql);
    let parsed = split
        .statements
        .iter()
        .filter_map(|statement| parse_statement(dialect, statement).ok())
        .flatten()
        .collect();
    (split.statements.len(), parsed)
}

fn measure(name: String, text: &str, dialect: &dyn Dialect, is_mysql: bool) -> DumpSpeed {
    let (statement_count, parsed_statements) = parse_all(dialect, text, is_mysql);
    let split_once = split_statements(text, dialect, is_mysql);

    let mut split_times = Vec::new();
    let mut parse_times = Vec::new();
    let mut extract_times = Vec::new();
    let mut total_times = Vec::new();
    for run in 0..WARM_UP_RUNS + TIMED_RUNS {
        let started = Instant::now();
        let split = split_statements(text, dialect, is_mysql);
        let split_milliseconds = elapsed_milliseconds(started);
        std::hint::black_box(&split);

        let started = Instant::now();
        let parsed: Vec<Statement> = split_once
            .statements
            .iter()
            .filter_map(|statement| parse_statement(dialect, statement).ok())
            .flatten()
            .collect();
        let parse_milliseconds = elapsed_milliseconds(started);
        std::hint::black_box(&parsed);

        let started = Instant::now();
        let extracted = extraction::extract(&parsed_statements, is_mysql);
        let extract_milliseconds = elapsed_milliseconds(started);
        std::hint::black_box(&extracted);

        let started = Instant::now();
        let (_, statements) = parse_all(dialect, text, is_mysql);
        let extracted = extraction::extract(&statements, is_mysql);
        let total_milliseconds = elapsed_milliseconds(started);
        std::hint::black_box(&extracted);

        if run >= WARM_UP_RUNS {
            split_times.push(split_milliseconds);
            parse_times.push(parse_milliseconds);
            extract_times.push(extract_milliseconds);
            total_times.push(total_milliseconds);
        }
    }
    DumpSpeed {
        name,
        bytes: text.len(),
        statement_count,
        split: timing(split_times),
        parse: timing(parse_times),
        extract: timing(extract_times),
        total: timing(total_times),
    }
}

pub fn run(results_folder: &Path) {
    let mut speeds = Vec::new();
    for fixture in &FIXTURES {
        let text = fs::read_to_string(fixture.path()).expect("the fixture can be read");
        let dialect = fixture.dialect();
        speeds.push(measure(
            format!("{} (`{}`)", fixture.name, fixture.relative_path),
            &text,
            dialect.as_ref(),
            fixture.is_mysql(),
        ));
    }

    let (generated_text, generated_table_count) = generate_sql(GENERATED_BYTES);
    let dialect = PostgreSqlDialect {};
    let (_, statements) = parse_all(&dialect, &generated_text, false);
    let generated = extraction::extract(&statements, false);
    let generated_check = format!(
        "Generated 1 MiB dump: `generate_sql` wrote {generated_table_count} tables; the extraction read {} tables, {} relationships (expected {}), {} columns, {} indexes, {} column comments, {} lost references.",
        generated.table_names.len(),
        generated.relationship_names.len(),
        generated_table_count - 1,
        generated.column_names.len(),
        generated.index_names.len(),
        generated.commented_column_names.len(),
        generated.lost_references.len(),
    );
    assert_eq!(generated.table_names.len(), generated_table_count);
    assert_eq!(
        generated.relationship_names.len(),
        generated_table_count - 1
    );
    speeds.push(measure(
        String::from("generated 1 MiB (PF-03.1 `generateSql`)"),
        &generated_text,
        &dialect,
        false,
    ));

    let report = speed_report(&speeds, &generated_check);
    print!("{report}");
    fs::write(results_folder.join("speed.md"), report).expect("the report can be written");
}

fn speed_report(speeds: &[DumpSpeed], generated_check: &str) -> String {
    let mut report = format!(
        "# Speed\n\n\
         Written by `cargo run --release -- --speed` in `spikes/sqlparser-coverage` (sqlparser \
         0.64.0, native release build); rewritten on every run. Per dump: {WARM_UP_RUNS} warm-up \
         runs, then {TIMED_RUNS} timed runs. Split is `split_statements`, parse is \
         `parse_statement` on every split statement, extract is `extraction::extract` on the \
         parsed statements, total is the three in a row. Times in ms, median / slowest.\n\n\
         {generated_check}\n\n\
         | Dump | Bytes | Statements | Split | Parse | Extract | Total median | Total slowest |\n\
         |---|---:|---:|---:|---:|---:|---:|---:|\n"
    );
    for speed in speeds {
        let _ = writeln!(
            report,
            "| {} | {} | {} | {:.2} / {:.2} | {:.2} / {:.2} | {:.2} / {:.2} | {:.2} | {:.2} |",
            speed.name,
            speed.bytes,
            speed.statement_count,
            speed.split.median,
            speed.split.slowest,
            speed.parse.median,
            speed.parse.slowest,
            speed.extract.median,
            speed.extract.slowest,
            speed.total.median,
            speed.total.slowest,
        );
    }
    report
}
