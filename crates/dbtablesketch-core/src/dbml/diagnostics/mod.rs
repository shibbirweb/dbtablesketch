//! What is wrong with a DBML text, in plain words and with its place (CM-05): the mistakes of the
//! grammar, what the mapping left out, and the settings. `messages.rs` has every sentence.
//!
//! An error is only what the model cannot hold. What the text may say but the diagram shows
//! differently, or not yet, is a notice.

mod messages;
mod settings_check;

use std::collections::HashSet;

use rowan::{TextRange, TextSize, WalkEvent};

use super::mapping::MappedText;
use super::parser::ParsedText;
use super::syntax_kind::SyntaxKind;
use super::syntax_tree::{SyntaxNode, SyntaxToken};
use super::syntax_view::{
    NameSyntax, NamedSyntax, ProjectSyntax, PropertySyntax, SyntaxView, blocks_at_the_top,
    visible_range,
};
use crate::model::Dialect;

/// How much a diagnostic matters.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Severity {
    /// The model cannot hold what the text says.
    Error,
    /// The text is fine, but the diagram shows something else or nothing for it.
    Notice,
}

/// One thing to tell about a text.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Diagnostic {
    /// Where it starts, in UTF-16 units as editors count.
    pub from: u32,
    /// Where it ends, in UTF-16 units.
    pub to: u32,
    /// Whether it is an error.
    pub severity: Severity,
    /// The sentence for people.
    pub message: String,
}

/// A diagnostic before its place is counted in UTF-16 units.
struct Finding {
    range: TextRange,
    severity: Severity,
    message: String,
}

impl Finding {
    fn error(range: TextRange, message: String) -> Self {
        Self {
            range,
            severity: Severity::Error,
            message,
        }
    }

    fn notice(range: TextRange, message: String) -> Self {
        Self {
            range,
            severity: Severity::Notice,
            message,
        }
    }
}

/// What to tell about `source`, in the order of the text. `parsed` and `mapped` are what the
/// parser and the mapping made of it, and `dialect` is the diagram's.
#[allow(dead_code, reason = "code mode and DBML import will call it")]
pub fn diagnose(
    source: &str,
    parsed: &ParsedText,
    mapped: &MappedText,
    dialect: Dialect,
) -> Vec<Diagnostic> {
    let lines = LineStarts::new(source);
    let mut findings: Vec<Finding> = Vec::new();
    // A name can be missing because a broken line hides it (D23 of the dbml-parser plan).
    let has_syntax_problem = !parsed.problems.is_empty();
    for problem in &mapped.problems {
        if has_syntax_problem && problem.kind.is_missing_name() {
            continue;
        }
        let message = messages::mapping_message(&problem.kind, |place| lines.line_of(place));
        findings.push(if problem.kind.is_notice() {
            Finding::notice(problem.range, message)
        } else {
            Finding::error(problem.range, message)
        });
    }
    check_tree(&parsed.tree, &mut findings);
    check_database_type(&parsed.tree, dialect, &mut findings);
    // One mistake is one message.
    let broken_lines: HashSet<usize> = parsed
        .problems
        .iter()
        .map(|problem| lines.line_of(problem.range.start()))
        .collect();
    findings.retain(|finding| !broken_lines.contains(&lines.line_of(finding.range.start())));
    findings.extend(parsed.problems.iter().map(|problem| {
        let written = source.get(std::ops::Range::<usize>::from(problem.range));
        let message = messages::syntax_message(problem.kind, written.unwrap_or_default());
        Finding::error(problem.range, message)
    }));
    findings.sort_by_key(|finding| (finding.range.start(), finding.range.end()));
    with_utf16_places(source, findings)
}

/// The line and column of `from` in `source`, both counted from 1, the column in UTF-16 units. A
/// `\r\n` is one line end.
#[allow(dead_code, reason = "the error list of code mode will call it")]
pub fn line_and_column(source: &str, from: u32) -> (u32, u32) {
    let mut line = 1;
    let mut column = 1;
    let mut units_before = 0;
    for character in source.chars() {
        if units_before >= from {
            break;
        }
        let unit_count = utf16_length(character);
        units_before += unit_count;
        if character == '\n' {
            line += 1;
            column = 1;
        } else {
            column += unit_count;
        }
    }
    (line, column)
}

fn utf16_length(character: char) -> u32 {
    if character.len_utf16() == 2 { 2 } else { 1 }
}

/// Where each line starts, to find the line of a place without going over the text again.
struct LineStarts(Vec<usize>);

impl LineStarts {
    fn new(source: &str) -> Self {
        let after_line_ends = source.match_indices('\n').map(|(offset, _)| offset + 1);
        Self(std::iter::once(0).chain(after_line_ends).collect())
    }

    /// The line of `place`, counted from 1.
    fn line_of(&self, place: TextSize) -> usize {
        self.0
            .partition_point(|line_start| *line_start <= usize::from(place))
    }
}

/// Counts the findings' places in UTF-16 units, in one walk over the text.
fn with_utf16_places(source: &str, findings: Vec<Finding>) -> Vec<Diagnostic> {
    let mut byte_offsets: Vec<usize> = findings
        .iter()
        .flat_map(|finding| [finding.range.start().into(), finding.range.end().into()])
        .collect();
    byte_offsets.sort_unstable();
    byte_offsets.dedup();
    let mut unit_offsets: Vec<u32> = Vec::with_capacity(byte_offsets.len());
    let mut walked_to = 0;
    let mut unit_count = 0;
    for byte_offset in &byte_offsets {
        let text_between = source.get(walked_to..*byte_offset).unwrap_or_default();
        unit_count += text_between.chars().map(utf16_length).sum::<u32>();
        walked_to = *byte_offset;
        unit_offsets.push(unit_count);
    }
    let units_at = |place: TextSize| {
        let position = byte_offsets.partition_point(|offset| *offset < usize::from(place));
        unit_offsets.get(position).copied().unwrap_or(unit_count)
    };
    findings
        .into_iter()
        .map(|finding| Diagnostic {
            from: units_at(finding.range.start()),
            to: units_at(finding.range.end()),
            severity: finding.severity,
            message: finding.message,
        })
        .collect()
}

/// Goes over the tree once for what a node shows by itself: settings, empty names and
/// expressions, and what the diagram does not show yet.
fn check_tree(root: &SyntaxNode, findings: &mut Vec<Finding>) {
    let mut events = root.preorder();
    while let Some(event) = events.next() {
        let WalkEvent::Enter(node) = event else {
            continue;
        };
        match node.kind() {
            SyntaxKind::LaterBlock => {
                findings.push(Finding::notice(
                    first_line_range(&node),
                    messages::not_shown_yet(),
                ));
                // What is in it is not the app's to check yet.
                events.skip_subtree();
            }
            SyntaxKind::PartialInjection => findings.push(Finding::notice(
                visible_range(&node),
                messages::not_shown_yet(),
            )),
            SyntaxKind::Property if !is_database_type(&node) => findings.push(Finding::notice(
                visible_range(&node),
                messages::not_shown_yet(),
            )),
            SyntaxKind::Settings => settings_check::check_settings(&node, findings),
            SyntaxKind::Name => check_name(node, findings),
            SyntaxKind::IndexPart | SyntaxKind::Check => {
                let empty_expression = tokens_in(&node).find(settings_check::is_empty_expression);
                findings.extend(empty_expression.map(|expression| {
                    Finding::error(expression.text_range(), messages::empty_expression())
                }));
            }
            _ => {}
        }
    }
}

fn tokens_in(node: &SyntaxNode) -> impl Iterator<Item = SyntaxToken> {
    node.children_with_tokens()
        .filter_map(|element| element.into_token())
}

/// Reports each part of a name that is empty. A type of only spaces counts as empty too.
fn check_name(node: SyntaxNode, findings: &mut Vec<Finding>) {
    let is_type_name = node
        .parent()
        .is_some_and(|parent| parent.kind() == SyntaxKind::ColumnType);
    let Some(name) = NameSyntax::cast(node) else {
        return;
    };
    for part in name.written_parts() {
        if part.text.is_empty() || (is_type_name && part.text.trim().is_empty()) {
            findings.push(Finding::error(part.range, messages::empty_name()));
        }
    }
}

/// The first line of a node's own text.
fn first_line_range(node: &SyntaxNode) -> TextRange {
    let range = visible_range(node);
    let mut line_range = None;
    for token in node
        .descendants_with_tokens()
        .filter_map(|element| element.into_token())
        .skip_while(|token| token.text_range().start() < range.start())
    {
        match token.kind() {
            SyntaxKind::Newline => break,
            SyntaxKind::Whitespace | SyntaxKind::LineComment | SyntaxKind::BlockComment => {}
            _ => {
                let token_range = token.text_range();
                line_range = Some(
                    line_range.map_or(token_range, |before: TextRange| before.cover(token_range)),
                );
            }
        }
    }
    line_range.unwrap_or(range)
}

/// Whether a property is the `database_type` of a project.
fn is_database_type(property: &SyntaxNode) -> bool {
    let is_in_project = property
        .ancestors()
        .any(|ancestor| ancestor.kind() == SyntaxKind::Project);
    is_in_project
        && PropertySyntax::cast(property.clone())
            .and_then(|property| property.name()?.single_part())
            .is_some_and(|name| name.eq_ignore_ascii_case("database_type"))
}

/// Other names a text can give a database than the one the app shows, in lower case and without
/// spaces and signs.
const DATABASE_NAMES: &[(&str, Dialect)] = &[
    ("postgres", Dialect::Postgresql),
    ("mssql", Dialect::Sqlserver),
    ("mssqlserver", Dialect::Sqlserver),
    ("microsoftsqlserver", Dialect::Sqlserver),
];

/// Whether `database_type` names `dialect`, with or without a version (`MySQL 8.0`).
fn names_dialect(database_type: &str, dialect: Dialect) -> bool {
    let plain_name = |name: &str| -> String {
        name.chars()
            .filter(|character| character.is_alphanumeric())
            .flat_map(char::to_lowercase)
            .collect()
    };
    let name = plain_name(database_type);
    let name = name.trim_end_matches(|character: char| character.is_ascii_digit());
    name == plain_name(dialect.display_name()) || DATABASE_NAMES.contains(&(name, dialect))
}

/// Tells when the first project names another database than the diagram's, which is never
/// changed from the text (CM-03.8).
fn check_database_type(root: &SyntaxNode, dialect: Dialect, findings: &mut Vec<Finding>) {
    let Some(project) = blocks_at_the_top::<ProjectSyntax>(root).next() else {
        return;
    };
    // The last one counts, as in the mapping.
    let value = project
        .properties()
        .filter(|property| is_database_type(property.syntax()))
        .filter_map(|property| property.value())
        .last();
    if let Some(value) = value {
        let database_type = value.text().or_else(|| value.words()).unwrap_or_default();
        if !names_dialect(&database_type, dialect) {
            findings.push(Finding::notice(
                value.range(),
                messages::other_dialect(dialect),
            ));
        }
    }
}
