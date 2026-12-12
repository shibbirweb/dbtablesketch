//! Spike #306: how much of each SQL fixture sqlparser-rs parses, as a whole file and statement by
//! statement, and what the parsed statements hold. Writes `results/parse-coverage.md` and
//! `results/extraction.md` and prints the parse summary table. With `--speed` it only times each
//! dump and a generated 1 MiB dump instead (part 3, `src/speed.rs`) and writes `results/speed.md`;
//! with `--gaps` it tries the identity pre-pass (`src/gap_workaround.rs`) instead.

mod extraction;
mod extraction_report;
mod fixtures;
mod gap_workaround;
mod reference_counts;
mod speed;
mod statement_splitter;

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::fs;
use std::path::PathBuf;
use std::time::Instant;

use sqlparser::ast::Statement;
use sqlparser::dialect::Dialect;
use sqlparser::parser::{Parser, ParserError};

use extraction_report::{DumpExtraction, extraction_report};
use fixtures::{FIXTURES, Fixture};
use statement_splitter::{SourceStatement, TokenizerFailure, split_statements};

struct FailedStatement {
    first_line: usize,
    kind: String,
    error: String,
    statement_start: String,
}

struct DumpResult {
    fixture: &'static Fixture,
    bytes: usize,
    /// `Ok(statement count)` or the first error.
    whole_file: Result<usize, String>,
    whole_file_milliseconds: f64,
    statement_count: usize,
    parsed_count: usize,
    /// Statements that parsed without an error into no statement at all.
    parsed_to_nothing_count: usize,
    failed: Vec<FailedStatement>,
    tokenizer_failures: Vec<TokenizerFailure>,
    /// Every statement that parsed, in the dump's order.
    parsed_statements: Vec<Statement>,
}

#[derive(Default)]
struct KindCount {
    parsed: usize,
    failed: usize,
}

fn main() {
    let results_folder = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("results");
    if std::env::args().any(|argument| argument == "--speed") {
        fs::create_dir_all(&results_folder).expect("the results folder can be created");
        speed::run(&results_folder);
        return;
    }
    if std::env::args().any(|argument| argument == "--gaps") {
        fs::create_dir_all(&results_folder).expect("the results folder can be created");
        gap_workaround::run(&results_folder);
        return;
    }

    let mut kind_counts: BTreeMap<String, KindCount> = BTreeMap::new();
    let results: Vec<DumpResult> = FIXTURES
        .iter()
        .map(|fixture| measure_dump(fixture, &mut kind_counts))
        .collect();

    let summary = summary_table(&results);
    print!("{summary}");

    let report = parse_coverage_report(&results, &summary, &kind_counts);
    fs::create_dir_all(&results_folder).expect("the results folder can be created");
    fs::write(results_folder.join("parse-coverage.md"), report).expect("the report can be written");

    let typescript_counts =
        reference_counts::read_typescript_counts(&results_folder.join("typescript-counts.json"));
    let typescript_problem = typescript_counts.as_ref().err().cloned();
    let dump_extractions: Vec<DumpExtraction> = results
        .iter()
        .map(|result| DumpExtraction {
            fixture: result.fixture,
            extracted: extraction::extract(&result.parsed_statements, result.fixture.is_mysql()),
            typescript: typescript_counts.as_ref().ok().and_then(|dumps| {
                dumps
                    .iter()
                    .find(|(relative_path, _)| relative_path == result.fixture.relative_path)
                    .map(|(_, counts)| counts)
            }),
            catalog: reference_counts::catalog_counts(result.fixture.relative_path),
        })
        .collect();
    let report = extraction_report(&dump_extractions, typescript_problem.as_deref());
    fs::write(results_folder.join("extraction.md"), report).expect("the report can be written");
}

fn measure_dump(
    fixture: &'static Fixture,
    kind_counts: &mut BTreeMap<String, KindCount>,
) -> DumpResult {
    let text = fs::read_to_string(fixture.path()).expect("the fixture can be read");
    let dialect = fixture.dialect();

    let started = Instant::now();
    let whole_file = Parser::parse_sql(dialect.as_ref(), &text)
        .map(|statements| statements.len())
        .map_err(|error| error.to_string());
    let whole_file_milliseconds = started.elapsed().as_secs_f64() * 1000.0;

    let split = split_statements(&text, dialect.as_ref(), fixture.is_mysql());
    let mut parsed_count = 0;
    let mut parsed_to_nothing_count = 0;
    let mut failed = Vec::new();
    let mut parsed_statements = Vec::new();
    for statement in &split.statements {
        let kind_count = kind_counts.entry(statement.kind.clone()).or_default();
        match parse_statement(dialect.as_ref(), statement) {
            Ok(statements) => {
                parsed_count += 1;
                kind_count.parsed += 1;
                if statements.is_empty() {
                    parsed_to_nothing_count += 1;
                }
                parsed_statements.extend(statements);
            }
            Err(error) => {
                kind_count.failed += 1;
                failed.push(FailedStatement {
                    first_line: statement.first_line,
                    kind: statement.kind.clone(),
                    error: error.to_string(),
                    statement_start: one_line_start(&statement.text, 100),
                });
            }
        }
    }

    DumpResult {
        fixture,
        bytes: text.len(),
        whole_file,
        whole_file_milliseconds,
        statement_count: split.statements.len(),
        parsed_count,
        parsed_to_nothing_count,
        failed,
        tokenizer_failures: split.tokenizer_failures,
        parsed_statements,
    }
}

fn parse_statement(
    dialect: &dyn Dialect,
    statement: &SourceStatement,
) -> Result<Vec<Statement>, ParserError> {
    Parser::new(dialect)
        .try_with_sql(&statement.text)?
        .parse_statements()
}

/// The first characters of a text on one line, runs of whitespace read as one space.
fn one_line_start(text: &str, character_limit: usize) -> String {
    let one_line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    cut_to(&one_line, character_limit)
}

fn cut_to(text: &str, character_limit: usize) -> String {
    if text.chars().count() <= character_limit {
        return text.to_string();
    }
    let cut: String = text.chars().take(character_limit).collect();
    format!("{cut}...")
}

/// Text for a markdown table cell: pipes escaped, line breaks read as spaces.
fn table_cell(text: &str) -> String {
    text.replace('|', "\\|").replace('\n', " ")
}

/// Text as inline code, fenced with more backticks than the text holds in a row.
fn inline_code(text: &str) -> String {
    let longest_backtick_run = text.split(|c| c != '`').map(str::len).max().unwrap_or(0);
    let fence = "`".repeat(longest_backtick_run + 1);
    table_cell(&format!("{fence} {text} {fence}"))
}

fn summary_table(results: &[DumpResult]) -> String {
    let mut table = String::from(
        "| Dump | Dialect | Bytes | Whole file parses | Whole file ms | Statements | Parsed | Failed |\n\
         |---|---|---:|---|---:|---:|---:|---:|\n",
    );
    let mut totals = (0, 0, 0, 0);
    for result in results {
        let whole_file = match &result.whole_file {
            Ok(statement_count) => format!("yes ({statement_count} statements)"),
            Err(error) => table_cell(&cut_to(error, 80)),
        };
        let _ = writeln!(
            table,
            "| {} (`{}`) | {} | {} | {} | {:.2} | {} | {} | {} |",
            result.fixture.name,
            result.fixture.relative_path,
            result.fixture.dialect_name,
            result.bytes,
            whole_file,
            result.whole_file_milliseconds,
            result.statement_count,
            result.parsed_count,
            result.failed.len(),
        );
        totals.0 += result.bytes;
        totals.1 += result.statement_count;
        totals.2 += result.parsed_count;
        totals.3 += result.failed.len();
    }
    let whole_file_count = results
        .iter()
        .filter(|result| result.whole_file.is_ok())
        .count();
    let _ = writeln!(
        table,
        "| All 13 | | {} | {whole_file_count} of {} | | {} | {} | {} |",
        totals.0,
        results.len(),
        totals.1,
        totals.2,
        totals.3,
    );
    table
}

fn parse_coverage_report(
    results: &[DumpResult],
    summary: &str,
    kind_counts: &BTreeMap<String, KindCount>,
) -> String {
    let mut report = String::new();
    report.push_str(
        "# Parse coverage\n\n\
         Written by `cargo run --release` in `spikes/sqlparser-coverage` (sqlparser 0.64.0); \
         rewritten on every run. Each dump is parsed as a whole file in its own dialect \
         (`MySqlDialect`, `PostgreSqlDialect`), then cut into statements \
         (`src/statement_splitter.rs`) and each statement is parsed alone. Times are one run \
         of a release build.\n\n## Summary\n\n",
    );
    report.push_str(summary);

    let parsed_to_nothing: usize = results
        .iter()
        .map(|result| result.parsed_to_nothing_count)
        .sum();
    let _ = writeln!(
        report,
        "\nStatements that parsed without an error into no statement at all: {parsed_to_nothing}."
    );

    report.push_str("\n## Kinds over all dumps\n\n| Kind | Parsed | Failed |\n|---|---:|---:|\n");
    for (kind, count) in kind_counts {
        let _ = writeln!(report, "| {kind} | {} | {} |", count.parsed, count.failed);
    }

    report.push_str("\n## Tokenizer failures\n\nParts of a dump the tokenizer could not read; the splitter cut them at `;` + line end instead.\n\n");
    let tokenizer_failures: Vec<_> = results
        .iter()
        .flat_map(|result| {
            result
                .tokenizer_failures
                .iter()
                .map(move |failure| (result, failure))
        })
        .collect();
    if tokenizer_failures.is_empty() {
        report.push_str("None.\n");
    } else {
        report.push_str("| Dump and line | Error |\n|---|---|\n");
        for (result, failure) in tokenizer_failures {
            let _ = writeln!(
                report,
                "| `{}`:{} | {} |",
                result.fixture.relative_path,
                failure.first_line,
                table_cell(&failure.error),
            );
        }
    }

    report.push_str("\n## Failed statements\n\n| Dump and line | Kind | Error | Statement start |\n|---|---|---|---|\n");
    for result in results {
        for failed in &result.failed {
            let _ = writeln!(
                report,
                "| `{}`:{} | {} | {} | {} |",
                result.fixture.relative_path,
                failed.first_line,
                failed.kind,
                table_cell(&failed.error),
                inline_code(&failed.statement_start),
            );
        }
    }
    report
}
