//! A table's block: its header and the order of the lines in it.

use std::collections::{HashMap, HashSet};
use std::ops::Range;

use super::super::dbml_text::dbml_name;
use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_tree::{ElementView, NodeView, SyntaxNode};
use super::super::syntax_view::{
    AliasSyntax, ColumnSyntax, NamedSyntax, RecordsSyntax, SyntaxView, SyntaxWithSettings,
    TableSyntax, WrittenName, blocks_at_the_top, body_of, range_of_names,
};
use super::super::write_dbml::present;
use super::Editing;
use super::columns::SettingEdits;
use super::names::replace_name;
use super::relationships::MovedRelationships;
use super::text_changes::{TextChanges, bytes};
use crate::model::{Id, Table};

/// A line that stands for an object: the object's id, and its place with the comments above it.
pub(super) type ObjectLine = (Id, Range<usize>);

/// The table a body belongs to, while its lines change.
pub(super) struct BodyPlace<'tree> {
    pub(super) body: NodeView<'tree>,
    /// Where the block's own first line is.
    pub(super) block_start: usize,
    /// The starts of the lines that go or move, where nothing can be put behind.
    pub(super) gone_lines: HashSet<usize>,
}

impl<'tree> BodyPlace<'tree> {
    /// The body of a block; `None` when it has none.
    pub(super) fn of(block: NodeView<'tree>, block_start: usize) -> Option<Self> {
        Some(Self {
            body: body_of(block)?,
            block_start,
            gone_lines: HashSet::new(),
        })
    }

    /// The end of the line with the `{`, behind its comment, or right behind the `{` when more
    /// stands on that line.
    pub(super) fn first_line_end(&self) -> usize {
        let mut end = bytes(self.body.text_range()).start;
        for element in self.body.elements() {
            match element {
                ElementView::Token(token)
                    if matches!(
                        token.kind,
                        SyntaxKind::LeftBrace | SyntaxKind::LineComment | SyntaxKind::BlockComment
                    ) =>
                {
                    end = bytes(token.range).end;
                }
                ElementView::Token(token) if token.kind == SyntaxKind::Whitespace => {}
                _ => break,
            }
        }
        end
    }

    /// The end of the last line that stays and is of a kind that comes before `rank`.
    pub(super) fn section_end(&self, rank: u8) -> Option<usize> {
        self.body
            .children()
            .filter(|line| rank_in_table(line.kind()) <= rank)
            .map(|line| bytes(line.text_range()))
            .filter(|line| !self.gone_lines.contains(&line.start))
            .map(|line| line.end)
            .last()
    }
}

/// The place of a kind of line in the writer's order.
fn rank_in_table(kind: SyntaxKind) -> u8 {
    match kind {
        SyntaxKind::IndexesBlock => 1,
        SyntaxKind::ChecksBlock => 2,
        SyntaxKind::Note => 3,
        SyntaxKind::Records => 4,
        _ => 0,
    }
}

/// Which of these places can stay where they are, as many as possible, while the others move
/// between them.
fn places_that_stay(places: &[usize]) -> HashSet<usize> {
    if places.is_sorted() {
        return places.iter().copied().collect();
    }
    // The longest row of rising places: the best row that ends at each, and the one before it.
    let mut lengths = vec![1_usize; places.len()];
    let mut previous: Vec<Option<usize>> = vec![None; places.len()];
    for end in 0..places.len() {
        for before in 0..end {
            if places[before] < places[end] && lengths[before] + 1 > lengths[end] {
                lengths[end] = lengths[before] + 1;
                previous[end] = Some(before);
            }
        }
    }
    let longest = lengths.iter().copied().max();
    let mut at = lengths.iter().position(|length| Some(*length) == longest);
    let mut staying = HashSet::new();
    while let Some(end) = at {
        staying.insert(places[end]);
        at = previous[end];
    }
    staying
}

/// Puts the lines of a block in the order of `ids`: those of others go, a new one is written by
/// `new_line`. `empty_place` is where the first line goes when none stays.
pub(super) fn arrange_lines(
    changes: &mut TextChanges,
    place: &mut BodyPlace,
    lines: &[ObjectLine],
    ids: &[&Id],
    empty_place: usize,
    new_line: &dyn Fn(&Id) -> String,
) {
    let places: HashMap<&Id, usize> = lines
        .iter()
        .enumerate()
        .map(|(place, (id, _))| (id, place))
        .collect();
    let known_places: Vec<usize> = ids
        .iter()
        .filter_map(|id| places.get(*id).copied())
        .collect();
    let staying = places_that_stay(&known_places);
    let wanted: HashSet<usize> = known_places.into_iter().collect();
    let first_line = lines.first().map(|(_, line)| line.start);
    let indentation = changes.indentation_inside(place.block_start, first_line);
    let mut moved_lines: HashMap<usize, String> = HashMap::new();
    for (number, (_, line)) in lines.iter().enumerate() {
        if staying.contains(&number) {
            continue;
        }
        place.gone_lines.insert(line.start);
        if wanted.contains(&number) {
            moved_lines.insert(number, changes.take_lines(line.clone()));
        } else {
            changes.delete_lines(line.clone());
        }
    }
    let mut last_end: Option<usize> = None;
    let mut waiting: Vec<String> = Vec::new();
    for id in ids {
        let number = places.get(*id).copied();
        if let Some(number) = number.filter(|number| staying.contains(number)) {
            let line = &lines[number].1;
            for text in waiting.drain(..) {
                match last_end {
                    Some(end) => changes.insert_lines_after(end, &text, place.block_start),
                    None => changes.insert_lines_before(line.start, &text),
                }
            }
            last_end = Some(line.end);
            continue;
        }
        waiting.push(
            match number.and_then(|number| moved_lines.remove(&number)) {
                Some(text) => format!("{indentation}{text}"),
                None => changes.styled(&[new_line(id)], &indentation, 0),
            },
        );
    }
    let end = last_end.unwrap_or(empty_place);
    for text in waiting {
        changes.insert_lines_after(end, &text, place.block_start);
    }
}

/// The records at the top of the text, by the table they are for.
type RecordsByTable<'tree> = HashMap<Id, Vec<RecordsSyntax<'tree>>>;

impl Editing<'_> {
    pub(super) fn edit_tables(
        &mut self,
        root: &SyntaxNode,
        tables: &[TableSyntax],
        moved: &MovedRelationships,
    ) {
        let mut records_at_the_top: RecordsByTable = HashMap::new();
        for records in blocks_at_the_top::<RecordsSyntax>(root) {
            let name = records.name().map(|name| name.written_parts());
            if let Some(table) = name.and_then(|name| self.before.named_table(&name)) {
                let blocks = records_at_the_top.entry(table.id.clone()).or_default();
                blocks.push(records);
            }
        }
        let are_names_same = self.after.are_as_in(&self.before);
        for (syntax, before) in tables.iter().zip(&self.before.schema.tables) {
            let node = bytes(syntax.syntax().text_range());
            let top_records = records_at_the_top.remove(&before.id).unwrap_or_default();
            let after = self.after.table(&before.id);
            let is_whole = self.to_write_anew.contains(&before.id);
            if after.is_none() || is_whole {
                for records in &top_records {
                    self.changes
                        .delete_lines(bytes(records.syntax().text_range()));
                }
            }
            match after {
                None => self.changes.delete_lines(node),
                Some(after) if is_whole => {
                    let range = bytes(syntax.range());
                    let indentation = self.changes.indentation_at(range.start);
                    let lines = self.writer.table_lines(after);
                    let block = self.changes.styled(&lines, indentation, 0);
                    self.changes
                        .replace(range, block.trim_start_matches([' ', '\t']));
                }
                Some(after) => {
                    let has_moved_setting = moved.settings_by_table.contains_key(&before.id);
                    let has_new_setting = self.writer.has_ref_settings(&before.id);
                    if before != after || !are_names_same || has_moved_setting || has_new_setting {
                        self.edit_table(syntax, before, after, moved, &top_records);
                    }
                }
            }
        }
    }

    fn edit_table(
        &mut self,
        syntax: &TableSyntax,
        before: &Table,
        after: &Table,
        moved: &MovedRelationships,
        top_records: &[RecordsSyntax],
    ) {
        let (Some(name), Some(mut place)) = (
            syntax.name(),
            BodyPlace::of(syntax.syntax(), bytes(syntax.range()).start),
        ) else {
            return;
        };
        self.edit_qualified_name(
            &name.written_parts(),
            (before.schema_id.as_ref(), &before.name),
            (after.schema_id.as_ref(), &after.name),
        );
        let header_end = self.edit_alias(syntax, bytes(name.range()).end, before, after);
        let settings = syntax.settings();
        let mut header = SettingEdits::new(&settings);
        let color = |table: &Table| present(table.color.as_ref()).map(str::to_owned);
        header.set_value(
            &mut self.changes,
            "headercolor",
            color(before),
            color(after),
        );
        let notes: Vec<_> = syntax.notes().collect();
        let new_note = self.edit_comment(
            &mut header,
            &notes,
            &before.comment,
            &after.comment,
            &mut place,
        );
        header.make(&mut self.changes, syntax.syntax(), header_end);

        let columns: Vec<ColumnSyntax> = syntax.columns().collect();
        let nothing = HashSet::new();
        let moved_settings = moved.settings_by_table.get(&before.id);
        self.edit_columns(&columns, before, after, moved_settings.unwrap_or(&nothing));
        let lines: Vec<ObjectLine> = columns
            .iter()
            .zip(&before.columns)
            .map(|(line, column)| (column.id.clone(), bytes(line.syntax().text_range())))
            .collect();
        let ids: Vec<&Id> = after.columns.iter().map(|column| &column.id).collect();
        let first_line_end = place.first_line_end();
        let writer = &self.writer;
        let new_line = |id: &Id| {
            let column = after.columns.iter().find(|column| column.id == *id);
            column.map_or_else(String::new, |column| writer.column_line(after, column))
        };
        arrange_lines(
            &mut self.changes,
            &mut place,
            &lines,
            &ids,
            first_line_end,
            &new_line,
        );
        self.edit_indexes(syntax, before, after, &mut place);
        self.edit_checks(syntax, before, after, &mut place);
        if let Some(note) = new_note {
            self.add_section(&place, 3, &[format!("  Note: {note}")]);
        }
        self.edit_records(syntax, top_records, before, after, &mut place);
    }

    /// Puts a section of a table's body behind those the writer has before it, with a blank line.
    pub(super) fn add_section(&mut self, place: &BodyPlace, rank: u8, lines: &[String]) {
        let first_line = place
            .body
            .children()
            .map(|line| bytes(line.text_range()).start)
            .next();
        let changes = &mut self.changes;
        let indentation = changes.indentation_inside(place.block_start, first_line);
        let section = changes.styled(lines, &indentation, 1);
        match place.section_end(rank) {
            Some(end) => {
                changes.insert_lines_after(end, "", place.block_start);
                changes.insert_lines_after(end, &section, place.block_start);
            }
            None => {
                changes.insert_lines_after(place.first_line_end(), &section, place.block_start);
            }
        }
    }

    /// Changes the name in the header of a table or an enum, with its schema.
    pub(super) fn edit_qualified_name(
        &mut self,
        written: &[WrittenName],
        (schema_id_before, name_before): (Option<&Id>, &str),
        (schema_id, name): (Option<&Id>, &str),
    ) {
        let schema_name = self.after.schema_name(schema_id);
        let is_same_schema = self.before.schema_name(schema_id_before) == schema_name;
        if is_same_schema {
            // `public.users` keeps its schema, which is the diagram's own.
            if name_before != name
                && let Some(last) = written.last()
            {
                self.changes.replace(bytes(last.range), dbml_name(name));
            }
            return;
        }
        let parts = schema_name.into_iter().chain([name]);
        let parts: Vec<String> = parts.map(str::to_owned).collect();
        replace_name(&mut self.changes, written, &parts);
    }

    /// Changes the `as` of a table and gives the end of the name and alias as they are now.
    fn edit_alias(
        &mut self,
        syntax: &TableSyntax,
        name_end: usize,
        before: &Table,
        after: &Table,
    ) -> usize {
        let written = syntax
            .syntax()
            .children()
            .find_map(AliasSyntax::cast)
            .map(|alias| bytes(alias.range()));
        let header_end = written.as_ref().map_or(name_end, |alias| alias.end);
        let (old, new) = (
            present(before.alias.as_ref()),
            present(after.alias.as_ref()),
        );
        if old == new {
            return header_end;
        }
        match (syntax.alias().map(|name| name.written_parts()), new) {
            (Some(name), Some(new)) => {
                if let Some(range) = range_of_names(&name) {
                    self.changes.replace(bytes(range), dbml_name(new));
                }
            }
            (Some(_), None) => self.changes.replace(name_end..header_end, ""),
            (None, Some(new)) => {
                self.changes
                    .insert(name_end, format!(" as {}", dbml_name(new)));
            }
            (None, None) => {}
        }
        header_end
    }
}
