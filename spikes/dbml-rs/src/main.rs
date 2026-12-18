//! Throwaway spike (#308): parses one fixture per Phase 2 DBML construct with
//! `dbml-rs`, writes `results/coverage.md`, then checks how far its tree goes
//! towards lossless editing and writes `results/lossless.md`.

use std::fmt::Write as _;
use std::fs;
use std::panic;
use std::path::{Path, PathBuf};

use dbml_rs::ast::*;
use dbml_rs::{parse_dbml, parse_dbml_unchecked};

const MANIFEST_DIRECTORY: &str = env!("CARGO_MANIFEST_DIR");
const LOSSLESS_FIXTURE: &str = "comments-line-and-block.dbml";

enum ParseOutcome {
  Parsed(Vec<String>),
  Failed { line: usize, column: usize, message: String },
  Panicked(String),
}

impl ParseOutcome {
  fn short_label(&self) -> String {
    match self {
      ParseOutcome::Parsed(_) => "parsed".to_string(),
      ParseOutcome::Failed { line, column, message } => {
        format!("failed at {line}:{column}: {}", message.replace('|', "\\|"))
      }
      ParseOutcome::Panicked(message) => format!("panicked: {message}"),
    }
  }
}

struct SpanCheck {
  checked: usize,
  mismatched: Vec<String>,
}

fn main() {
  panic::set_hook(Box::new(|_| {}));

  // `cargo run --release -- <file.dbml>` checks one file and writes nothing.
  if let Some(single_file_path) = std::env::args().nth(1) {
    let source = fs::read_to_string(&single_file_path).expect("read the given file");
    println!("grammar: {}", run_parser(&source, false).short_label());
    println!("checked: {}", run_parser(&source, true).short_label());
    return;
  }

  let fixtures_directory = Path::new(MANIFEST_DIRECTORY).join("fixtures");
  let results_directory = Path::new(MANIFEST_DIRECTORY).join("results");
  fs::create_dir_all(&results_directory).expect("create results folder");

  let fixture_paths = list_fixture_paths(&fixtures_directory);
  let coverage_report = build_coverage_report(&fixture_paths);
  fs::write(results_directory.join("coverage.md"), &coverage_report).expect("write coverage.md");

  let lossless_source =
    fs::read_to_string(fixtures_directory.join(LOSSLESS_FIXTURE)).expect("read lossless fixture");
  let lossless_report = build_lossless_report(&lossless_source);
  fs::write(results_directory.join("lossless.md"), &lossless_report).expect("write lossless.md");

  println!("{coverage_report}");
  println!("{lossless_report}");
}

fn list_fixture_paths(fixtures_directory: &Path) -> Vec<PathBuf> {
  let mut fixture_paths: Vec<PathBuf> = fs::read_dir(fixtures_directory)
    .expect("read fixtures folder")
    .map(|entry| entry.expect("fixture entry").path())
    .filter(|path| path.extension().is_some_and(|extension| extension == "dbml"))
    .collect();
  fixture_paths.sort();
  fixture_paths
}

fn build_coverage_report(fixture_paths: &[PathBuf]) -> String {
  let mut table_rows = String::new();
  let mut details = String::new();
  let mut grammar_parsed_count = 0;
  let mut checked_parsed_count = 0;
  let mut span_checked_total = 0;
  let mut span_mismatches_total: Vec<String> = Vec::new();

  for fixture_path in fixture_paths {
    let fixture_name = fixture_path.file_name().unwrap().to_string_lossy().to_string();
    let source = fs::read_to_string(fixture_path).expect("read fixture");

    let grammar_outcome = run_parser(&source, false);
    let checked_outcome = run_parser(&source, true);
    if matches!(grammar_outcome, ParseOutcome::Parsed(_)) {
      grammar_parsed_count += 1;
    }
    if matches!(checked_outcome, ParseOutcome::Parsed(_)) {
      checked_parsed_count += 1;
    }

    if let Ok(Ok(schema)) = panic::catch_unwind(|| parse_dbml_unchecked(&source)) {
      let span_check = check_spans(&schema);
      span_checked_total += span_check.checked;
      for mismatch in span_check.mismatched {
        span_mismatches_total.push(format!("{fixture_name}: {mismatch}"));
      }
    }

    writeln!(
      table_rows,
      "| `{fixture_name}` | {} | {} |",
      grammar_outcome.short_label(),
      checked_outcome.short_label()
    )
    .unwrap();

    writeln!(details, "### {fixture_name}\n").unwrap();
    match &grammar_outcome {
      ParseOutcome::Parsed(summary_lines) => {
        details.push_str("```text\n");
        for summary_line in summary_lines {
          details.push_str(summary_line);
          details.push('\n');
        }
        details.push_str("```\n\n");
      }
      other => {
        writeln!(details, "Grammar: {}\n", other.short_label()).unwrap();
      }
    }
  }

  let mut report = String::new();
  writeln!(report, "# dbml-rs 1.0.1 coverage\n").unwrap();
  writeln!(
    report,
    "Written by `cargo run --release` in `spikes/dbml-rs/`. \"Grammar\" is `parse_dbml_unchecked` (syntax only); \"Checked\" is `parse_dbml` (syntax plus the crate's semantic checks).\n"
  )
  .unwrap();
  writeln!(
    report,
    "Fixtures: {}. Grammar parsed: {grammar_parsed_count}. Checked parsed: {checked_parsed_count}.\n",
    fixture_paths.len()
  )
  .unwrap();
  writeln!(
    report,
    "Span check (identifier and literal spans slice the source to their `raw` text): {} checked, {} mismatched.\n",
    span_checked_total,
    span_mismatches_total.len()
  )
  .unwrap();
  for mismatch in &span_mismatches_total {
    writeln!(report, "- {mismatch}").unwrap();
  }
  if !span_mismatches_total.is_empty() {
    report.push('\n');
  }
  writeln!(report, "| Fixture | Grammar | Checked |\n|---|---|---|").unwrap();
  report.push_str(&table_rows);
  writeln!(report, "\n## What the tree holds per fixture\n").unwrap();
  report.push_str(&details);
  report
}

fn run_parser(source: &str, is_checked: bool) -> ParseOutcome {
  let result = panic::catch_unwind(|| {
    let parse_result = if is_checked { parse_dbml(source) } else { parse_dbml_unchecked(source) };
    match parse_result {
      Ok(schema) => ParseOutcome::Parsed(describe_schema(&schema)),
      Err(error) => {
        let (line, column) = match error.line_col {
          pest::error::LineColLocation::Pos(position) => position,
          pest::error::LineColLocation::Span(start, _) => start,
        };
        ParseOutcome::Failed { line, column, message: error.variant.message().to_string() }
      }
    }
  });
  match result {
    Ok(outcome) => outcome,
    Err(payload) => {
      let message = payload
        .downcast_ref::<String>()
        .cloned()
        .or_else(|| payload.downcast_ref::<&str>().map(|text| text.to_string()))
        .unwrap_or_else(|| "unknown panic".to_string());
      ParseOutcome::Panicked(message)
    }
  }
}

// ---------------------------------------------------------------------------
// Summaries of what the tree holds
// ---------------------------------------------------------------------------

fn describe_schema(schema: &SchemaBlock) -> Vec<String> {
  let mut lines = Vec::new();
  for block in &schema.blocks {
    match block {
      TopLevelBlock::Project(project) => describe_project(project, &mut lines),
      TopLevelBlock::Table(table) => describe_table(table, &mut lines),
      TopLevelBlock::TableGroup(table_group) => describe_table_group(table_group, &mut lines),
      TopLevelBlock::Note(note) => {
        lines.push(format!("top-level note (no name field): {}", describe_literal(&note.value)))
      }
      TopLevelBlock::Ref(reference) => describe_ref(reference, &mut lines),
      TopLevelBlock::Enum(enum_block) => describe_enum(enum_block, &mut lines),
    }
  }
  lines
}

fn describe_project(project: &ProjectBlock, lines: &mut Vec<String>) {
  lines.push(format!(
    "project {} database_type={:?} note={}",
    project.ident.raw,
    project.database_type,
    project.note.as_ref().map(|note| describe_literal(&note.value)).unwrap_or_else(|| "none".to_string())
  ));
  for property in &project.properties {
    lines.push(format!("  property {}: {}", property.key.raw, describe_literal(&property.value)));
  }
}

fn describe_table(table: &TableBlock, lines: &mut Vec<String>) {
  lines.push(format!(
    "table {}{} alias={} settings=[{}]",
    table.ident.schema.as_ref().map(|schema| format!("{}.", schema.raw)).unwrap_or_default(),
    table.ident.name.raw,
    table.ident.alias.as_ref().map(|alias| alias.raw.clone()).unwrap_or_else(|| "none".to_string()),
    table.settings.as_ref().map(|settings| describe_attributes(&settings.attributes)).unwrap_or_default()
  ));
  for column in &table.cols {
    lines.push(format!(
      "  column {} type raw={:?} name={:?} args={:?} arrays={:?}",
      column.name.raw, column.r#type.raw, column.r#type.type_name, column.r#type.args, column.r#type.arrays
    ));
    if let Some(settings) = &column.settings {
      lines.push(format!(
        "    pk={} unique={} nullable={:?} increment={} default={:?} note={:?}",
        settings.is_pk,
        settings.is_unique,
        settings.nullable,
        settings.is_incremental,
        settings.default,
        settings.note
      ));
      for inline_ref in &settings.refs {
        lines.push(format!("    inline ref {:?} {}", inline_ref.rel, describe_ref_ident(&inline_ref.rhs)));
      }
      lines.push(format!("    attributes=[{}]", describe_attributes(&settings.attributes)));
    }
  }
  if let Some(indexes) = &table.indexes {
    for index in &indexes.defs {
      let columns: Vec<String> = index
        .cols
        .iter()
        .map(|index_column| match index_column {
          IndexesColumnType::String(identifier) => identifier.raw.clone(),
          IndexesColumnType::Expr(literal) => format!("expression {}", literal.raw),
        })
        .collect();
      lines.push(format!(
        "  index ({}) type={:?} unique={} pk={} name={:?} note={:?} attributes=[{}]",
        columns.join(", "),
        index.settings.as_ref().and_then(|settings| settings.r#type.clone()),
        index.settings.as_ref().is_some_and(|settings| settings.is_unique),
        index.settings.as_ref().is_some_and(|settings| settings.is_pk),
        index.settings.as_ref().and_then(|settings| settings.name.clone()),
        index.settings.as_ref().and_then(|settings| settings.note.clone()),
        index.settings.as_ref().map(|settings| describe_attributes(&settings.attributes)).unwrap_or_default()
      ));
    }
  }
  if let Some(note) = &table.note {
    lines.push(format!("  note {}", describe_literal(&note.value)));
  }
}

fn describe_table_group(table_group: &TableGroupBlock, lines: &mut Vec<String>) {
  lines.push(format!(
    "table group {} settings=[{}] note={}",
    table_group.ident.raw,
    table_group.settings.as_ref().map(|settings| describe_attributes(&settings.attributes)).unwrap_or_default(),
    table_group.note.as_ref().map(|note| describe_literal(&note.value)).unwrap_or_else(|| "none".to_string())
  ));
  for item in &table_group.items {
    lines.push(format!(
      "  member {}{}",
      item.schema.as_ref().map(|schema| format!("{}.", schema.raw)).unwrap_or_default(),
      item.ident_alias.raw
    ));
  }
}

fn describe_ref(reference: &RefBlock, lines: &mut Vec<String>) {
  lines.push(format!(
    "ref name={} {} {:?} {} settings=[{}] on_delete={:?} on_update={:?}",
    reference.name.as_ref().map(|name| name.raw.clone()).unwrap_or_else(|| "none".to_string()),
    describe_ref_ident(&reference.lhs),
    reference.rel,
    describe_ref_ident(&reference.rhs),
    reference.settings.as_ref().map(|settings| describe_attributes(&settings.attributes)).unwrap_or_default(),
    reference.settings.as_ref().and_then(|settings| settings.on_delete.clone()),
    reference.settings.as_ref().and_then(|settings| settings.on_update.clone()),
  ));
}

fn describe_enum(enum_block: &EnumBlock, lines: &mut Vec<String>) {
  lines.push(format!(
    "enum {}{}",
    enum_block.ident.schema.as_ref().map(|schema| format!("{}.", schema.raw)).unwrap_or_default(),
    enum_block.ident.name.raw
  ));
  for enum_value in &enum_block.values {
    lines.push(format!(
      "  value {} note={:?}",
      enum_value.value.raw,
      enum_value.settings.as_ref().and_then(|settings| settings.note.clone())
    ));
  }
}

fn describe_ref_ident(ref_ident: &RefIdent) -> String {
  let columns: Vec<&str> = ref_ident.compositions.iter().map(|column| column.raw.as_str()).collect();
  format!(
    "{}{}.({})",
    ref_ident.schema.as_ref().map(|schema| format!("{}.", schema.raw)).unwrap_or_default(),
    ref_ident.table.raw,
    columns.join(", ")
  )
}

fn describe_attributes(attributes: &[Attribute]) -> String {
  attributes
    .iter()
    .map(|attribute| match &attribute.value {
      Some(literal) => format!("{}: {}", attribute.key.raw, describe_literal(literal)),
      None => attribute.key.raw.clone(),
    })
    .collect::<Vec<_>>()
    .join(", ")
}

fn describe_literal(literal: &Literal) -> String {
  format!("{:?} as {:?}", literal.raw, literal.value)
}

// ---------------------------------------------------------------------------
// Span check: every identifier and literal span slices the source to its raw text
// ---------------------------------------------------------------------------

fn check_spans(schema: &SchemaBlock) -> SpanCheck {
  let mut span_check = SpanCheck { checked: 0, mismatched: Vec::new() };
  let source = schema.input;
  let check_identifier = |identifier: &Ident, span_check: &mut SpanCheck| {
    span_check.checked += 1;
    let sliced = source.get(identifier.span_range.clone()).unwrap_or("<out of range>");
    if sliced != identifier.raw {
      span_check.mismatched.push(format!(
        "identifier {:?} at {:?} slices to {:?}",
        identifier.raw, identifier.span_range, sliced
      ));
    }
  };
  let check_literal = |literal: &Literal, span_check: &mut SpanCheck| {
    span_check.checked += 1;
    let sliced = source.get(literal.span_range.clone()).unwrap_or("<out of range>");
    if sliced != literal.raw {
      span_check.mismatched.push(format!(
        "literal {:?} at {:?} slices to {:?}",
        literal.raw, literal.span_range, sliced
      ));
    }
  };

  for block in &schema.blocks {
    match block {
      TopLevelBlock::Table(table) => {
        check_identifier(&table.ident.name, &mut span_check);
        for column in &table.cols {
          check_identifier(&column.name, &mut span_check);
          if let Some(settings) = &column.settings {
            for attribute in &settings.attributes {
              check_identifier(&attribute.key, &mut span_check);
              if let Some(literal) = &attribute.value {
                check_literal(literal, &mut span_check);
              }
            }
          }
        }
        if let Some(note) = &table.note {
          check_literal(&note.value, &mut span_check);
        }
      }
      TopLevelBlock::Ref(reference) => {
        for ref_ident in [&reference.lhs, &reference.rhs] {
          check_identifier(&ref_ident.table, &mut span_check);
          for column in &ref_ident.compositions {
            check_identifier(column, &mut span_check);
          }
        }
      }
      TopLevelBlock::Enum(enum_block) => {
        check_identifier(&enum_block.ident.name, &mut span_check);
        for enum_value in &enum_block.values {
          check_identifier(&enum_value.value, &mut span_check);
        }
      }
      TopLevelBlock::TableGroup(table_group) => {
        check_identifier(&table_group.ident, &mut span_check);
        for item in &table_group.items {
          check_identifier(&item.ident_alias, &mut span_check);
        }
      }
      TopLevelBlock::Project(project) => {
        check_identifier(&project.ident, &mut span_check);
        for property in &project.properties {
          check_identifier(&property.key, &mut span_check);
          check_literal(&property.value, &mut span_check);
        }
      }
      TopLevelBlock::Note(note) => check_literal(&note.value, &mut span_check),
    }
  }
  span_check
}

// ---------------------------------------------------------------------------
// Lossless check
// ---------------------------------------------------------------------------

fn build_lossless_report(source: &str) -> String {
  let schema = parse_dbml(source).expect("the lossless fixture parses");
  let table = schema.tables()[0].clone();
  let mut report = String::new();

  writeln!(report, "# dbml-rs 1.0.1 lossless check\n").unwrap();
  writeln!(report, "Fixture `{LOSSLESS_FIXTURE}`:\n\n```dbml\n{source}```\n").unwrap();

  // 1. Comments: are they anywhere in the tree?
  let tree_debug_text = format!("{:?}", schema.blocks);
  let comment_texts = ["The users of the shop", "the primary key", "the login name"];
  writeln!(report, "## 1. Comments in the tree\n").unwrap();
  for comment_text in comment_texts {
    writeln!(
      report,
      "- `{comment_text}`: in the source {}, in the tree {}",
      source.contains(comment_text),
      tree_debug_text.contains(comment_text)
    )
    .unwrap();
  }

  // 2. Spans: what each node covers.
  writeln!(report, "\n## 2. Spans of the table's nodes\n").unwrap();
  writeln!(report, "| Node | Span | Source text |\n|---|---|---|").unwrap();
  let mut write_span_row = |node_name: &str, span_range: &std::ops::Range<usize>| {
    writeln!(
      report,
      "| {node_name} | {:?} | `{}` |",
      span_range,
      source[span_range.clone()].replace('\n', "\\n")
    )
    .unwrap();
  };
  write_span_row("whole file", &schema.span_range);
  write_span_row("table", &table.span_range);
  write_span_row("table name", &table.ident.name.span_range);
  for column in &table.cols {
    write_span_row(&format!("column {}", column.name.raw), &column.span_range);
    write_span_row(&format!("column {} name", column.name.raw), &column.name.span_range);
    write_span_row(&format!("column {} type", column.name.raw), &column.r#type.span_range);
    if let Some(settings) = &column.settings {
      write_span_row(&format!("column {} settings", column.name.raw), &settings.span_range);
    }
  }

  // 3. Rebuild from the tree: dbml-rs has no writer, so the closest is our own
  //    printer over the tree. Comments and formatting cannot come back.
  writeln!(report, "\n## 3. Rebuild from the tree alone (a printer we would write)\n").unwrap();
  let rebuilt_from_tree = write_table_from_tree(&table);
  writeln!(
    report,
    "```dbml\n{rebuilt_from_tree}```\n\nEqual to the source: {}.\n",
    rebuilt_from_tree == source
  )
  .unwrap();

  // 4. Rebuild from the gaps between spans: the source between nodes holds the
  //    keywords, punctuation, whitespace and comments, all mixed.
  writeln!(report, "## 4. Gaps between the table's child spans\n").unwrap();
  let mut previous_end = table.span_range.start;
  let mut child_spans: Vec<std::ops::Range<usize>> = vec![table.ident.span_range.clone()];
  child_spans.extend(table.cols.iter().map(|column| column.span_range.clone()));
  for child_span in &child_spans {
    writeln!(report, "- gap {:?}: `{}`", previous_end..child_span.start, source[previous_end..child_span.start].replace('\n', "\\n")).unwrap();
    previous_end = child_span.end;
  }
  writeln!(report, "- gap {:?}: `{}`", previous_end..table.span_range.end, source[previous_end..table.span_range.end].replace('\n', "\\n")).unwrap();

  // 5. Rename one column by its name span: a minimal text edit, comments kept.
  writeln!(report, "\n## 5. Rename column `name` to `login_name` by splicing its span\n").unwrap();
  let name_column = table.cols.iter().find(|column| column.name.to_string == "name").expect("name column");
  let renamed_source = replace_span(source, &name_column.name.span_range, "login_name");
  let renamed_parses = parse_dbml(&renamed_source).is_ok();
  writeln!(
    report,
    "```dbml\n{renamed_source}```\n\nComments kept: {}. Re-parses: {renamed_parses}.\n",
    comment_texts.iter().all(|comment_text| renamed_source.contains(comment_text))
  )
  .unwrap();

  // 6. Delete column `id` by its span: the trailing comment and the line stay.
  writeln!(report, "## 6. Delete column `id` by its span alone\n").unwrap();
  let id_column = table.cols.iter().find(|column| column.name.to_string == "id").expect("id column");
  let deleted_source = replace_span(source, &id_column.span_range, "");
  writeln!(
    report,
    "```dbml\n{deleted_source}```\n\nThe column's trailing comment `// the primary key` is left behind: {}.\n",
    deleted_source.contains("the primary key")
  )
  .unwrap();

  // 7. Insert a column after the last one: position from the span, indentation
  //    copied from the source by hand.
  writeln!(report, "## 7. Insert column `email varchar [unique]` after the last column\n").unwrap();
  let last_column = table.cols.last().expect("a column");
  let line_start = source[..last_column.span_range.start].rfind('\n').map_or(0, |index| index + 1);
  let indentation = &source[line_start..last_column.span_range.start];
  let inserted_text = format!("\n{indentation}email varchar [unique]");
  let inserted_source = replace_span(
    source,
    &(last_column.span_range.end..last_column.span_range.end),
    &inserted_text,
  );
  writeln!(
    report,
    "```dbml\n{inserted_source}```\n\nRe-parses: {}.\n",
    parse_dbml(&inserted_source).is_ok()
  )
  .unwrap();

  // 8. Where node spans end: a node whose last part is optional and missing
  //    ends after the whitespace and comments pest skipped while trying it.
  writeln!(report, "## 8. Where node spans end\n").unwrap();
  writeln!(report, "| Source | Node | Span text |\n|---|---|---|").unwrap();
  let span_end_sources = [
    "Table users {\n  name varchar // the login\n}\n",
    "Table users {\n  name varchar [unique] // the login\n}\n",
    "Table users // the users\n{\n  id int\n}\n",
  ];
  for span_end_source in span_end_sources {
    let span_end_schema = parse_dbml_unchecked(span_end_source).expect("span end source parses");
    let span_end_table = span_end_schema.tables()[0].clone();
    let escaped_source = span_end_source.replace('\n', "\\n");
    writeln!(
      report,
      "| `{escaped_source}` | table identifier | `{}` |",
      span_end_source[span_end_table.ident.span_range.clone()].replace('\n', "\\n")
    )
    .unwrap();
    let first_column = &span_end_table.cols[0];
    writeln!(
      report,
      "| `{escaped_source}` | column {} | `{}` |",
      first_column.name.raw,
      span_end_source[first_column.span_range.clone()].replace('\n', "\\n")
    )
    .unwrap();
  }
  report.push('\n');

  report
}

fn replace_span(source: &str, span_range: &std::ops::Range<usize>, replacement: &str) -> String {
  let mut edited_source = String::with_capacity(source.len() + replacement.len());
  edited_source.push_str(&source[..span_range.start]);
  edited_source.push_str(replacement);
  edited_source.push_str(&source[span_range.end..]);
  edited_source
}

fn write_table_from_tree(table: &TableBlock) -> String {
  let mut text = format!("Table {} {{\n", table.ident.name.raw);
  for column in &table.cols {
    write!(text, "  {} {}", column.name.raw, column.r#type.raw).unwrap();
    if let Some(settings) = &column.settings {
      write!(text, " [{}]", describe_attribute_source(&settings.attributes)).unwrap();
    }
    text.push('\n');
  }
  text.push_str("}\n");
  text
}

fn describe_attribute_source(attributes: &[Attribute]) -> String {
  attributes
    .iter()
    .map(|attribute| match &attribute.value {
      Some(literal) => format!("{}: {}", attribute.key.raw, literal.raw),
      None => attribute.key.raw.clone(),
    })
    .collect::<Vec<_>>()
    .join(", ")
}
