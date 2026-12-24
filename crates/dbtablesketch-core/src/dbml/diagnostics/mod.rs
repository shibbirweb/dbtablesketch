//! What is wrong with a DBML text, in plain words and with its place (CM-05): the mistakes of the
//! grammar, what the mapping left out, and the settings. `messages.rs` has every sentence.
//!
//! An error is only what the model cannot hold. What the text may say but the diagram shows
//! differently, or not yet, is a notice.

mod messages;
mod reading_log;
mod settings_check;

use std::collections::HashSet;

use rowan::{TextRange, TextSize};

use super::mapping::MappedText;
use super::parser::{ParsedText, SyntaxProblem};
use super::syntax_kind::SyntaxKind;
use super::syntax_tree::{NodeView, SyntaxNode};
use super::syntax_view::{
    NameSyntax, NamedSyntax, ProjectSyntax, PropertySyntax, SyntaxView, ValueSyntax,
    blocks_at_the_top, visible_range,
};
use crate::model::Dialect;

pub use reading_log::{LogEntry, ReadingLog, reading_log};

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
    /// Whether it stands for a whole block that the diagram does not hold.
    is_left_out_block: bool,
}

impl Finding {
    fn error(range: TextRange, message: String) -> Self {
        Self {
            range,
            severity: Severity::Error,
            message,
            is_left_out_block: false,
        }
    }

    fn notice(range: TextRange, message: String) -> Self {
        Self {
            range,
            severity: Severity::Notice,
            message,
            is_left_out_block: false,
        }
    }

    fn left_out_block(header_range: TextRange) -> Self {
        Self {
            is_left_out_block: true,
            ..Self::notice(header_range, messages::not_shown_yet())
        }
    }
}

/// What to tell about `source`, in the order of the text. `parsed` and `mapped` are what the
/// parser and the mapping made of it, and `dialect` is the diagram's.
pub fn diagnose(
    source: &str,
    parsed: &ParsedText,
    mapped: &MappedText,
    dialect: Dialect,
) -> Vec<Diagnostic> {
    let lines = LineStarts::new(source);
    let mut findings = find_in_model(&lines, parsed, mapped, dialect);
    // One mistake is one message.
    let broken_lines: HashSet<usize> = parsed
        .problems
        .iter()
        .map(|problem| lines.line_of(problem.range.start()))
        .collect();
    findings.retain(|finding| !broken_lines.contains(&lines.line_of(finding.range.start())));
    findings.extend(
        parsed
            .problems
            .iter()
            .map(|problem| Finding::error(problem.range, syntax_problem_message(source, problem))),
    );
    sort_by_place(&mut findings);
    with_utf16_places(source, findings)
}

/// What to tell about some blocks of a text by themselves: their settings, names and expressions,
/// and what the diagram does not show yet. They have no mistake in their grammar and no project.
pub(super) fn diagnose_alone(source: &str, parsed: &ParsedText) -> Vec<Diagnostic> {
    let mut findings = Vec::new();
    check_tree(&parsed.tree, &mut findings);
    sort_by_place(&mut findings);
    with_utf16_places(source, findings)
}

/// The sentence for a mistake of the grammar in `source`.
fn syntax_problem_message(source: &str, problem: &SyntaxProblem) -> String {
    let written = source.get(std::ops::Range::<usize>::from(problem.range));
    messages::syntax_message(problem.kind, written.unwrap_or_default())
}

fn sort_by_place(findings: &mut [Finding]) {
    findings.sort_by_key(|finding| (finding.range.start(), finding.range.end()));
}

/// The first mistake of the grammar in a text, for a reader that takes no broken text (IM-09.7).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SyntaxError {
    /// The line it starts on, counted from 1.
    pub line: u32,
    /// The column it starts at, counted from 1 in UTF-16 units.
    pub column: u32,
    /// The sentence for people.
    pub message: String,
}

/// The first mistake of the grammar in `source`; `None` when it has none.
pub fn first_syntax_error(source: &str, parsed: &ParsedText) -> Option<SyntaxError> {
    let problem = parsed.problems.first()?;
    let text_before = source.get(..problem.range.start().into())?;
    let (line, column) = line_and_column(text_before, u32::MAX);
    Some(SyntaxError {
        line,
        column,
        message: syntax_problem_message(source, problem),
    })
}

/// What the model and the settings have to tell, in no order.
fn find_in_model(
    lines: &LineStarts,
    parsed: &ParsedText,
    mapped: &MappedText,
    dialect: Dialect,
) -> Vec<Finding> {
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
    findings
}

/// The line and column of `from` in `source`, both counted from 1, the column in UTF-16 units. A
/// `\r\n` is one line end.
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
/// expressions, and what the diagram does not show yet. `check_database_type` has the project's
/// `database_type`.
fn check_tree(root: &SyntaxNode, findings: &mut Vec<Finding>) {
    let root = NodeView::new(root);
    let mut nodes = vec![(root, SyntaxKind::Root, false)];
    while let Some((node, parent_kind, is_in_project)) = nodes.pop() {
        let kind = node.kind();
        match kind {
            SyntaxKind::LaterBlock => {
                findings.push(Finding::left_out_block(first_line_range(node)));
                // What is in it is not the app's to check yet.
                continue;
            }
            SyntaxKind::PartialInjection => findings.push(Finding::notice(
                visible_range(node),
                messages::not_shown_yet(),
            )),
            SyntaxKind::Property => {
                let is_database_type = is_in_project
                    && PropertySyntax::cast(node).is_some_and(|node| is_database_type(&node));
                if !is_database_type {
                    findings.push(Finding::notice(
                        visible_range(node),
                        messages::not_shown_yet(),
                    ));
                }
            }
            SyntaxKind::Settings => settings_check::check_settings(node, parent_kind, findings),
            SyntaxKind::Name => {
                check_name(node, parent_kind == SyntaxKind::ColumnType, findings);
            }
            SyntaxKind::IndexPart | SyntaxKind::Check => {
                let empty_expression = node.tokens().find(settings_check::is_empty_expression);
                findings.extend(empty_expression.map(|expression| {
                    Finding::error(expression.range, messages::empty_expression())
                }));
            }
            _ => {}
        }
        let is_in_project = is_in_project || kind == SyntaxKind::Project;
        let first_child = nodes.len();
        nodes.extend(node.children().map(|child| (child, kind, is_in_project)));
        // The last one put here is the next one taken.
        if let Some(children) = nodes.get_mut(first_child..) {
            children.reverse();
        }
    }
}

/// Reports each part of a name that is empty. A type of only spaces counts as empty too.
fn check_name(node: NodeView, is_type_name: bool, findings: &mut Vec<Finding>) {
    let Some(name) = NameSyntax::cast(node) else {
        return;
    };
    for part in name.quoted_parts() {
        if part.text.is_empty() || (is_type_name && part.text.trim().is_empty()) {
            findings.push(Finding::error(part.range, messages::empty_name()));
        }
    }
}

/// The first line of a node's own text.
fn first_line_range(node: NodeView) -> TextRange {
    let range = visible_range(node);
    let mut line_range = None;
    for token in node
        .all_tokens()
        .skip_while(|token| token.range.start() < range.start())
    {
        match token.kind {
            SyntaxKind::Newline => break,
            SyntaxKind::Whitespace | SyntaxKind::LineComment | SyntaxKind::BlockComment => {}
            _ => {
                line_range = Some(
                    line_range.map_or(token.range, |before: TextRange| before.cover(token.range)),
                );
            }
        }
    }
    line_range.unwrap_or(range)
}

/// Whether a property of a project is its `database_type`.
fn is_database_type(property: &PropertySyntax) -> bool {
    let name = property.name().and_then(|name| name.single_part());
    name.is_some_and(|name| name.eq_ignore_ascii_case("database_type"))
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

/// The `database_type` of the first project. The last one counts, as in the mapping.
fn database_type_value(root: &SyntaxNode) -> Option<ValueSyntax<'_>> {
    blocks_at_the_top::<ProjectSyntax>(root)
        .next()?
        .properties()
        .filter(is_database_type)
        .filter_map(|property| property.value())
        .last()
}

fn database_type_in(value: &ValueSyntax) -> String {
    value.text().or_else(|| value.words()).unwrap_or_default()
}

/// The dialect the text says it is written for; `None` when it names none we know.
pub fn named_dialect(parsed: &ParsedText) -> Option<Dialect> {
    let database_type = database_type_in(&database_type_value(&parsed.tree)?);
    Dialect::ALL
        .into_iter()
        .find(|dialect| names_dialect(&database_type, *dialect))
}

/// Tells when the first project names another database than the diagram's, which is never
/// changed from the text (CM-03.8).
fn check_database_type(root: &SyntaxNode, dialect: Dialect, findings: &mut Vec<Finding>) {
    if let Some(value) = database_type_value(root) {
        let database_type = database_type_in(&value);
        if !names_dialect(&database_type, dialect) {
            findings.push(Finding::notice(
                value.range(),
                messages::other_dialect(dialect),
            ));
        }
    }
}
