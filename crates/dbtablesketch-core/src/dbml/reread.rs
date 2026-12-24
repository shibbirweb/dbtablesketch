//! Reads an edited text again without reading all of it (CM-03.6). Most edits change one table,
//! and nothing else in a text depends on what they change there. So [`KnownText`] keeps the last
//! text without a mistake and where its blocks stand, finds the lines that differ, and reads those
//! alone. Whenever more could depend on them (another name, a column a relationship links, a
//! mistake, any block that is no table) it gives nothing, and the whole text is read.
//!
//! What it gives is what a reading of the whole text gives, which `reread_tests.rs` compares.

use std::ops::Range;

use super::diagnostics::{Diagnostic, Severity, diagnose_alone};
use super::edits::bytes;
use super::mapping::{known_enum_id, map_table_alone, table_links};
use super::matching::keep_known_table;
use super::parser::{ParsedText, parse};
use super::syntax_kind::SyntaxKind;
use super::syntax_tree::NodeView;
use super::syntax_view::{TableSyntax, blocks_at_the_top};
use crate::model::{Dialect, Id, SchemaSection, Table};

/// A block at the top of a text.
#[derive(Clone, Debug)]
struct Block {
    is_table: bool,
    range: Range<usize>,
}

/// A text that was read, with what an edit of it needs.
#[derive(Debug)]
pub struct KnownText {
    text: String,
    dialect: Dialect,
    /// In text order.
    blocks: Vec<Block>,
    /// What there is to tell about it; no errors.
    diagnostics: Vec<Diagnostic>,
}

/// What an edit changed.
#[derive(Debug)]
pub struct Reread {
    /// The table it is in, when that says something else now, with its place in the schema.
    pub changed_table: Option<(usize, Table)>,
    /// What to tell about the whole text.
    pub diagnostics: Vec<Diagnostic>,
}

/// The lines of an edit in the text before and after it, with the blocks they hold.
struct EditedLines {
    before: Range<usize>,
    after: Range<usize>,
    /// The places of the blocks in the list: one table or none.
    blocks: Range<usize>,
}

/// How many bytes are the same at the start of both, or at their end. Whole pieces are compared
/// first, since the texts are large and mostly the same.
fn same_length(first: &[u8], second: &[u8], is_at_end: bool) -> usize {
    let most = first.len().min(second.len());
    let piece = |bytes: &'_ [u8], from: usize, to: usize| match is_at_end {
        true => bytes.len() - to..bytes.len() - from,
        false => from..to,
    };
    let mut length = 0;
    let mut piece_length = 1_024;
    while length < most && piece_length > 0 {
        let end = (length + piece_length).min(most);
        if first[piece(first, length, end)] == second[piece(second, length, end)] {
            length = end;
        } else {
            piece_length /= 2;
        }
    }
    length
}

fn units_in(text: &str) -> u32 {
    if text.is_ascii() {
        return u32::try_from(text.len()).unwrap_or(u32::MAX);
    }
    text.chars()
        .map(|character| if character.len_utf16() == 2 { 2 } else { 1 })
        .sum()
}

impl KnownText {
    /// Notes a text that was read; `None` when its edits need all of it: it has errors, sentences
    /// that name a line, or records at the top, which depend on the columns of tables. `has_problems`
    /// tells whether the mapping reported any.
    pub fn new(
        text: &str,
        dialect: Dialect,
        parsed: &ParsedText,
        has_problems: bool,
        diagnostics: &[Diagnostic],
    ) -> Option<Self> {
        let has_errors = diagnostics
            .iter()
            .any(|found| found.severity == Severity::Error);
        if has_errors || has_problems {
            return None;
        }
        let blocks: Vec<(SyntaxKind, Range<usize>)> = NodeView::new(&parsed.tree)
            .children()
            .map(|block| (block.kind(), bytes(block.text_range())))
            .collect();
        if blocks.iter().any(|(kind, _)| *kind == SyntaxKind::Records) {
            return None;
        }
        let blocks = blocks.into_iter().map(|(kind, range)| Block {
            is_table: kind == SyntaxKind::Table,
            range,
        });
        Some(Self {
            text: text.to_owned(),
            dialect,
            blocks: blocks.collect(),
            diagnostics: diagnostics.to_vec(),
        })
    }

    /// Reads `text`, the known one after an edit, and takes its place. `schema` is what the known
    /// one says, with the ids of the diagram. `None`, with nothing changed, when the whole text has
    /// to be read.
    pub fn reread(
        &mut self,
        text: &str,
        dialect: Dialect,
        schema: &SchemaSection,
        new_id: &mut dyn FnMut() -> Id,
    ) -> Option<Reread> {
        if dialect != self.dialect {
            return None;
        }
        let lines = self.edited_lines(text)?;
        let (old_lines, new_lines) = (&self.text[lines.before.clone()], &text[lines.after.clone()]);
        let parsed = parse(new_lines);
        let new_blocks: Vec<NodeView> = NodeView::new(&parsed.tree).children().collect();
        let is_same_kind = new_blocks.len() == lines.blocks.len()
            && new_blocks
                .iter()
                .all(|block| block.kind() == SyntaxKind::Table);
        if !is_same_kind || !parsed.problems.is_empty() {
            return None;
        }
        let found = diagnose_alone(new_lines, &parsed);
        if found.iter().any(|one| one.severity == Severity::Error) {
            return None;
        }
        let new_ranges: Vec<Range<usize>> = new_blocks
            .iter()
            .map(|block| {
                let range = bytes(block.text_range());
                lines.after.start + range.start..lines.after.start + range.end
            })
            .collect();
        let mut changed_table = None;
        if !lines.blocks.is_empty() {
            let blocks_before = self.blocks.get(..lines.blocks.start)?;
            let place = blocks_before.iter().filter(|block| block.is_table).count();
            let known = schema.tables.get(place)?;
            let table = reread_table(old_lines, &parsed, dialect, known, schema, new_id)?;
            changed_table = (table != *known).then_some((place, table));
        }
        let diagnostics = self.diagnostics_after(&lines, old_lines, new_lines, found);

        let (old_end, new_end) = (lines.before.end, lines.after.end);
        for block in &mut self.blocks[lines.blocks.end..] {
            block.range =
                block.range.start - old_end + new_end..block.range.end - old_end + new_end;
        }
        for (block, range) in self.blocks[lines.blocks.clone()].iter_mut().zip(new_ranges) {
            block.range = range;
        }
        self.text.replace_range(lines.before, new_lines);
        self.diagnostics.clone_from(&diagnostics);
        Some(Reread {
            changed_table,
            diagnostics,
        })
    }

    /// The whole lines around what differs in `text`: from the block before to the block after it,
    /// so the parser reads them alone as it does among the others.
    fn edited_lines(&self, text: &str) -> Option<EditedLines> {
        let (old, new) = (self.text.as_bytes(), text.as_bytes());
        let mut from = same_length(old, new, false);
        let same_at_end = same_length(&old[from..], &new[from..], true);
        let mut old_to = old.len() - same_at_end;
        let new_to = new.len() - same_at_end;
        // A block the edit only touches can be longer or shorter after it.
        let first = self.blocks.partition_point(|block| block.range.end < from);
        let after = |old_to: usize| {
            let starts_before = |block: &Block| block.range.start <= old_to;
            self.blocks.partition_point(starts_before).max(first)
        };
        let mut after_blocks = after(old_to);
        // Lines put in or taken out right before a block: the line end counted as changed can as
        // well be the one before them, and the block is not touched then.
        let is_before_block = after_blocks > first
            && self.blocks[after_blocks - 1].range.start == old_to
            && from > 0
            && new_to > 0
            && old[old_to - 1] == b'\n'
            && new[new_to - 1] == b'\n'
            && (first == 0 || self.blocks[first - 1].range.end < from - 1);
        if is_before_block {
            from -= 1;
            old_to -= 1;
            after_blocks = after(old_to);
        }
        debug_assert!(from <= old_to, "an edit has a start and an end");
        let after = after_blocks;
        let blocks = first..after;
        let is_one_table = match self.blocks.get(blocks.clone())? {
            [] => true,
            [block] => block.is_table,
            _ => false,
        };
        if !is_one_table {
            return None;
        }
        let start = match first.checked_sub(1) {
            Some(before) => self.blocks[before].range.end,
            None => 0,
        };
        let end = match self.blocks.get(after) {
            Some(next) => {
                let spaces: &[char] = &[' ', '\t'];
                self.text[..next.range.start].trim_end_matches(spaces).len()
            }
            None => old.len(),
        };
        // The line ends at both sides are there before and after the edit.
        let begins_line = start == 0 || matches!(old.get(start), Some(b'\n' | b'\r'));
        let ends_line = end == old.len() || (end > old_to && old[end - 1] == b'\n');
        if !begins_line || !ends_line || start > end {
            return None;
        }
        Some(EditedLines {
            before: start..end,
            after: start..new.len() - (old.len() - end),
            blocks,
        })
    }

    /// What to tell about the text after the edit, in text order: `found` in the edited lines, and
    /// what was told of the others at its new place.
    fn diagnostics_after(
        &self,
        lines: &EditedLines,
        old_lines: &str,
        new_lines: &str,
        found: Vec<Diagnostic>,
    ) -> Vec<Diagnostic> {
        if self.diagnostics.is_empty() && found.is_empty() {
            return found;
        }
        let start = units_in(&self.text[..lines.before.start]);
        let old_end = start + units_in(old_lines);
        let new_end = start + units_in(new_lines);
        let moved = |one: Diagnostic, from: u32, to: u32| Diagnostic {
            from: one.from - from + to,
            to: one.to - from + to,
            ..one
        };
        let known = || self.diagnostics.iter().cloned();
        let before = known().filter(|one| one.from < start);
        let after = known().filter(|one| one.from >= old_end);
        before
            .chain(found.into_iter().map(|one| moved(one, 0, start)))
            .chain(after.map(|one| moved(one, old_end, new_end)))
            .collect()
    }
}

/// The table in `parsed`, which stood in `old_lines` as `known`, with the ids it had. `None` when
/// something outside of it could change with it.
fn reread_table(
    old_lines: &str,
    parsed: &ParsedText,
    dialect: Dialect,
    known: &Table,
    schema: &SchemaSection,
    new_id: &mut dyn FnMut() -> Id,
) -> Option<Table> {
    let mapped = map_table_alone(parsed, dialect, &schema.schemas, &schema.enums)?;
    let old_parsed = parse(old_lines);
    let old_table = blocks_at_the_top::<TableSyntax>(&old_parsed.tree).next()?;
    if table_links(&old_table)? != mapped.links {
        return None;
    }
    // Relationships name columns, so each linked one has to be there under its name.
    let linked_ids: Vec<&Id> = schema
        .relationships
        .iter()
        .flat_map(|relationship| [&relationship.from, &relationship.to])
        .filter(|end| end.table_id == known.id)
        .flat_map(|end| &end.column_ids)
        .collect();
    let name_in = |table: &'_ Table, id: &Id| -> Option<String> {
        let column = table.columns.iter().find(|column| column.id == *id);
        column.map(|column| column.name.clone())
    };
    let linked_names: Vec<String> = linked_ids
        .iter()
        .map(|id| name_in(known, id))
        .collect::<Option<_>>()?;
    let has_linked_columns = linked_names.iter().all(|name| {
        mapped
            .table
            .columns
            .iter()
            .any(|column| column.name == *name)
    });
    if !has_linked_columns {
        return None;
    }
    let enums = schema.enums.iter().enumerate();
    let enum_ids = enums.map(|(place, found)| (known_enum_id(place), found.id.clone()));
    Some(keep_known_table(
        mapped.table,
        known,
        enum_ids.collect(),
        new_id,
    ))
}
