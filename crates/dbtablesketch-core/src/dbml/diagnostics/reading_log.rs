//! The log of a text that is read once, as an import does (IM-09.6): the diagnostics with their
//! line, and by its header each block the diagram does not hold.

use std::collections::HashSet;

use rowan::TextRange;

use super::messages::shown;
use super::{LineStarts, find_in_model, sort_by_place};
use crate::dbml::mapping::MappedText;
use crate::dbml::parser::ParsedText;
use crate::model::Dialect;

/// One entry of the log.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LogEntry {
    /// The line it is about, counted from 1.
    pub line: u64,
    /// The diagnostic's sentence, or the block's header.
    pub text: String,
}

/// What to tell about a text that was read, each list in the order of the text.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ReadingLog {
    /// What the diagram does not show as written.
    pub warnings: Vec<LogEntry>,
    /// The blocks that are not in the diagram.
    pub left_out_blocks: Vec<LogEntry>,
    /// The line of each of `MappedText::outside_relationships`, which have no warning: the
    /// diagram the text goes into can have their table.
    pub outside_relationship_lines: Vec<u64>,
}

/// The header of a block without its brace, on one line.
fn header_text(source: &str, header_range: TextRange) -> String {
    let header = source.get(std::ops::Range::<usize>::from(header_range));
    let header = header.unwrap_or_default();
    shown(header.strip_suffix('{').unwrap_or(header).trim_end())
}

/// The log of `source`, a text without a syntax error (`first_syntax_error`). `parsed` and
/// `mapped` are what the parser and the mapping made of it, and `dialect` is the one it was read
/// in.
pub fn reading_log(
    source: &str,
    parsed: &ParsedText,
    mapped: &MappedText,
    dialect: Dialect,
) -> ReadingLog {
    let lines = LineStarts::new(source);
    let line_of = |range: TextRange| lines.line_of(range.start()) as u64;
    let outside_ranges: Vec<TextRange> = mapped
        .outside_relationships
        .iter()
        .map(|relationship| relationship.table_range)
        .collect();
    let missing_tables: HashSet<TextRange> = outside_ranges.iter().copied().collect();
    let mut warnings = Vec::new();
    let mut left_out_blocks = Vec::new();
    let mut findings = find_in_model(&lines, parsed, mapped, dialect);
    sort_by_place(&mut findings);
    for finding in findings {
        let line = line_of(finding.range);
        if finding.is_left_out_block {
            let text = header_text(source, finding.range);
            left_out_blocks.push(LogEntry { line, text });
        } else if !missing_tables.contains(&finding.range) {
            let text = finding.message;
            warnings.push(LogEntry { line, text });
        }
    }
    // Two settings of one line that are not shown yet are told once.
    warnings.dedup();
    ReadingLog {
        warnings,
        left_out_blocks,
        outside_relationship_lines: outside_ranges.into_iter().map(line_of).collect(),
    }
}
