//! The blocks beside the tables: enums, groups, sticky notes and the project, and the places of new
//! blocks. `relationships.rs` has the relationships.

use std::collections::{HashMap, HashSet};
use std::ops::Range;

use super::super::dbml_text::{dbml_name, dbml_string};
use super::super::mapping::ProjectDetails;
use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_tree::{NodeView, SyntaxNode};
use super::super::syntax_view::{
    EnumSyntax, EnumValueSyntax, NamedSyntax, NoteSyntax, ProjectSyntax, StickyNoteSyntax,
    SyntaxView, SyntaxWithSettings, TableGroupSyntax, blocks_at_the_top,
};
use super::super::write_dbml::{enum_value_line, note_lines, note_name, present};
use super::Editing;
use super::columns::{SettingEdits, written_note};
use super::relationships::MovedRelationships;
use super::tables::{BodyPlace, ObjectLine, arrange_lines};
use super::text_changes::bytes;
use crate::model::{Enum, EnumValue, Group, Id, Note};

/// Whether a text says the same of both groups. The tables in them are not looked at.
pub(super) fn is_same_group(read: &Group, group: &Group) -> bool {
    read.name == group.name
        && present(read.color.as_ref()) == present(group.color.as_ref())
        && read.comment == group.comment
}

/// Whether a text says the same of both notes. One without a name has any in a text.
pub(super) fn is_same_note(read: &Note, note: &Note) -> bool {
    let name = present(note.name.as_ref());
    read.content == note.content && (name.is_none() || read.name.as_deref() == name)
}

impl Editing<'_> {
    pub(super) fn edit_other_objects(&mut self, root: &SyntaxNode) {
        let enums = blocks_at_the_top::<EnumSyntax>(root);
        for (syntax, before) in enums.zip(&self.before.schema.enums) {
            self.edit_enum(&syntax, before);
        }
        let groups = blocks_at_the_top::<TableGroupSyntax>(root);
        for (syntax, before) in groups.zip(&self.before.schema.groups) {
            self.edit_group(&syntax, before);
        }
        let notes = blocks_at_the_top::<StickyNoteSyntax>(root);
        for (syntax, before) in notes.zip(&self.before.schema.notes) {
            self.edit_note(&syntax, before);
        }
    }

    /// Replaces a block by the writer's lines; the comments around it stay.
    fn write_block_anew(&mut self, range: Range<usize>, lines: &[String]) {
        let indentation = self.changes.indentation_at(range.start);
        let block = self.changes.styled(lines, indentation, 0);
        self.changes
            .replace(range, block.trim_start_matches([' ', '\t']));
    }

    fn edit_enum(&mut self, syntax: &EnumSyntax, before: &Enum) {
        let mut enums = self.after.schema.enums.iter();
        let Some(after) = enums.find(|found| found.id == before.id) else {
            self.changes
                .delete_lines(bytes(syntax.syntax().text_range()));
            return;
        };
        let values: Vec<EnumValueSyntax> = syntax.values().collect();
        let can_edit =
            values.len() == before.values.len() && !self.to_write_anew.contains(&before.id);
        let place = BodyPlace::of(syntax.syntax(), bytes(syntax.range()).start);
        let (Some(name), Some(mut place)) = (syntax.name().filter(|_| can_edit), place) else {
            let lines = self.writer.enum_lines(after);
            self.write_block_anew(bytes(syntax.range()), &lines);
            return;
        };
        self.edit_qualified_name(
            &name.written_parts(),
            (before.schema_id.as_ref(), &before.name),
            (after.schema_id.as_ref(), &after.name),
        );
        let name_end = bytes(name.range()).end;
        self.edit_note_setting(syntax, name_end, &before.comment, &after.comment);
        if before.values != after.values {
            self.edit_enum_values(&values, before, after, &mut place);
        }
    }

    /// Changes the `note` in the settings of a line that has its name end at `name_end`.
    fn edit_note_setting<'tree>(
        &mut self,
        syntax: &impl SyntaxWithSettings<'tree>,
        name_end: usize,
        before: &str,
        after: &str,
    ) {
        if before != after {
            let settings = syntax.settings();
            let mut edits = SettingEdits::new(&settings);
            let (before, after) = (written_note(before), written_note(after));
            edits.set_value(&mut self.changes, "note", before, after);
            edits.make(&mut self.changes, syntax.syntax(), name_end);
        }
    }

    /// The values have no ids. One is known by its name; in lists of one length, one whose old
    /// name is gone was renamed.
    fn edit_enum_values(
        &mut self,
        lines: &[EnumValueSyntax],
        before: &Enum,
        after: &Enum,
        place: &mut BodyPlace,
    ) {
        let place_of =
            |values: &[EnumValue], name: &str| values.iter().position(|value| value.name == name);
        let has_same_length = before.values.len() == after.values.len();
        let new_values = after.values.iter().enumerate();
        let new_ids: Vec<Id> = new_values
            .map(|(number, value)| {
                let known = place_of(&before.values, &value.name).or_else(|| {
                    let old = before.values.get(number).filter(|_| has_same_length)?;
                    let is_renamed = place_of(&after.values, &old.name).is_none();
                    is_renamed.then_some(number)
                });
                known.map_or_else(|| format!("new {number}"), |known| known.to_string())
            })
            .collect();
        let values: HashMap<&Id, &EnumValue> = new_ids.iter().zip(&after.values).collect();
        let mut object_lines: Vec<ObjectLine> = Vec::new();
        for (number, (line, old)) in lines.iter().zip(&before.values).enumerate() {
            let id = number.to_string();
            if let Some(new) = values.get(&id)
                && let Some(name) = line.name()
            {
                let name = bytes(name.range());
                self.edit_note_setting(line, name.end, &old.comment, &new.comment);
                if old.name != new.name {
                    self.changes.replace(name, dbml_name(&new.name));
                }
            }
            object_lines.push((id, bytes(line.syntax().text_range())));
        }
        let ids: Vec<&Id> = new_ids.iter().collect();
        let new_line = |id: &Id| {
            let value = values.get(id);
            value.map_or_else(String::new, |value| enum_value_line(value))
        };
        let empty_place = place.first_line_end();
        arrange_lines(
            &mut self.changes,
            place,
            &object_lines,
            &ids,
            empty_place,
            &new_line,
        );
    }

    /// Changes the name and the note of the first `Project`. A name it does not have stays out; a
    /// new description gets a note.
    pub(super) fn edit_project(&mut self, root: &SyntaxNode, project: &ProjectDetails) {
        let Some(syntax) = blocks_at_the_top::<ProjectSyntax>(root).next() else {
            return;
        };
        if let Some(new_name) = project.name.as_ref().filter(|name| !name.trim().is_empty())
            && let Some(written) = syntax.name().and_then(|name| name.written_parts().pop())
            && written.text != *new_name
        {
            self.changes
                .replace(bytes(written.range), dbml_name(new_name));
        }
        let place = BodyPlace::of(syntax.syntax(), bytes(syntax.range()).start);
        let (Some(new_note), Some(mut place)) = (&project.note, place) else {
            return;
        };
        let notes: Vec<NoteSyntax> = syntax.notes().collect();
        let said = notes.last().and_then(NoteSyntax::text).unwrap_or_default();
        let mut no_settings = SettingEdits::new(&[]);
        let added = self.edit_comment(&mut no_settings, &notes, &said, new_note, &mut place);
        if let Some(note) = added {
            let last_line = place.body.children().last();
            let last_line = last_line.map(|line| bytes(line.text_range()));
            let start = last_line.as_ref().map(|line| line.start);
            let indentation = self.changes.indentation_inside(place.block_start, start);
            let end = last_line.map_or_else(|| place.first_line_end(), |line| line.end);
            let line = self
                .changes
                .styled(&[format!("Note: {note}")], &indentation, 0);
            self.changes
                .insert_lines_after(end, &line, place.block_start);
        }
    }

    fn edit_group(&mut self, syntax: &TableGroupSyntax, before: &Group) {
        let mut groups = self.after.schema.groups.iter();
        let Some(after) = groups.find(|found| found.id == before.id) else {
            self.changes
                .delete_lines(bytes(syntax.syntax().text_range()));
            return;
        };
        if self.to_write_anew.contains(&before.id) {
            let lines = self.writer.group_lines(after);
            self.write_block_anew(bytes(syntax.range()), &lines);
            return;
        }
        let (Some(name), Some(mut place)) = (
            syntax.name(),
            BodyPlace::of(syntax.syntax(), bytes(syntax.range()).start),
        ) else {
            return;
        };
        if before.name != after.name
            && let Some(last) = name.written_parts().last()
        {
            self.changes
                .replace(bytes(last.range), dbml_name(&after.name));
        }
        let settings = syntax.settings();
        let mut header = SettingEdits::new(&settings);
        let color = |group: &Group| present(group.color.as_ref()).map(str::to_owned);
        header.set_value(&mut self.changes, "color", color(before), color(after));
        let notes: Vec<_> = syntax.notes().collect();
        let new_note = self.edit_comment(
            &mut header,
            &notes,
            &before.comment,
            &after.comment,
            &mut place,
        );
        if let Some(note) = new_note {
            header.add(format!("note: {note}"));
        }
        header.make(&mut self.changes, syntax.syntax(), bytes(name.range()).end);
        self.edit_group_members(syntax, before, &mut place);
    }

    /// The tables of a group. Their order in the text says nothing.
    fn edit_group_members(
        &mut self,
        syntax: &TableGroupSyntax,
        group: &Group,
        place: &mut BodyPlace,
    ) {
        let mut lines: Vec<ObjectLine> = Vec::new();
        for member in syntax.members() {
            let name = member.name().map(|name| name.written_parts());
            let Some(table) = name.and_then(|name| self.before.named_table(&name)) else {
                continue;
            };
            let line = bytes(member.syntax().text_range());
            let new_table = self.after.table(&table.id);
            // A line that names a table a second time, or one of an earlier group, says nothing and
            // stays while the table does.
            let is_spare = table.group_id.as_ref() != Some(&group.id)
                || lines.iter().any(|(id, _)| *id == table.id);
            if is_spare {
                let joins =
                    new_table.is_some_and(|table| table.group_id.as_ref() == Some(&group.id));
                if new_table.is_none() {
                    self.changes.delete_lines(line);
                } else if joins && !lines.iter().any(|(id, _)| *id == table.id) {
                    lines.push((table.id.clone(), line));
                }
                continue;
            }
            lines.push((table.id.clone(), line));
        }
        let wanted: Vec<&Id> = self
            .after
            .schema
            .tables
            .iter()
            .filter(|table| table.group_id.as_ref() == Some(&group.id))
            .map(|table| &table.id)
            .collect();
        let wanted_ids: HashSet<&Id> = wanted.iter().copied().collect();
        let known_ids: HashSet<&Id> = lines.iter().map(|(id, _)| id).collect();
        let staying = lines.iter().map(|(id, _)| id);
        let ids: Vec<&Id> = staying
            .filter(|id| wanted_ids.contains(id))
            .chain(wanted.iter().copied().filter(|id| !known_ids.contains(id)))
            .collect();
        let empty_place = place.first_line_end();
        let (writer, after) = (&self.writer, &self.after);
        let new_line = |id: &Id| {
            let table = after.table(id);
            table.map_or_else(String::new, |table| writer.member_name(table))
        };
        arrange_lines(
            &mut self.changes,
            place,
            &lines,
            &ids,
            empty_place,
            &new_line,
        );
    }

    fn edit_note(&mut self, syntax: &StickyNoteSyntax, before: &Note) {
        let notes = &self.after.schema.notes;
        let Some(position) = notes.iter().position(|found| found.id == before.id) else {
            self.changes
                .delete_lines(bytes(syntax.syntax().text_range()));
            return;
        };
        let after = &notes[position];
        if self.to_write_anew.contains(&before.id) {
            self.write_block_anew(bytes(syntax.range()), &note_lines(position, after));
            return;
        }
        // One without a name is known by its place, which changes with the notes before it.
        let new_name = note_name(position, after);
        if let Some(name) = syntax.name()
            && name.single_part().as_ref() != Some(&new_name)
        {
            self.changes
                .replace(bytes(name.range()), dbml_name(&new_name));
        }
        if before.content != after.content
            && let Some(value) = syntax.value()
        {
            self.changes
                .replace(bytes(value.range()), dbml_string(&after.content));
        }
    }

    /// Writes the blocks of new objects: behind the last one of their kind, or at the end of the
    /// text in the writer's order when there is none (CM-04.3).
    pub(super) fn add_blocks(&mut self, root: &SyntaxNode, moved: &MovedRelationships) {
        let (before, after) = (self.before.schema, self.after.schema);
        let writer = &self.writer;
        let nodes = |kind: SyntaxKind| -> Vec<Range<usize>> {
            let blocks = NodeView::new(root).children();
            blocks
                .filter(|block| block.kind() == kind)
                .map(|block| bytes(block.text_range()))
                .collect()
        };
        let new_relationships: Vec<String> = {
            let known: HashSet<&Id> = before.relationships.iter().map(|one| &one.id).collect();
            after
                .relationships
                .iter()
                .filter(|one| !known.contains(&one.id) || moved.to_write.contains(&one.id))
                .filter_map(|one| writer.relationship_line(one))
                .collect()
        };
        let enums = NewBlocks {
            nodes: nodes(SyntaxKind::Enum),
            known: before.enums.iter().map(|one| &one.id).collect(),
            objects: after.enums.iter().map(|one| (&one.id, one)).collect(),
        };
        let tables = NewBlocks {
            nodes: nodes(SyntaxKind::Table),
            known: before.tables.iter().map(|one| &one.id).collect(),
            objects: after.tables.iter().map(|one| (&one.id, one)).collect(),
        };
        let groups = NewBlocks {
            nodes: nodes(SyntaxKind::TableGroup),
            known: before.groups.iter().map(|one| &one.id).collect(),
            objects: after.groups.iter().map(|one| (&one.id, one)).collect(),
        };
        let notes = NewBlocks {
            nodes: nodes(SyntaxKind::StickyNote),
            known: before.notes.iter().map(|one| &one.id).collect(),
            objects: after
                .notes
                .iter()
                .enumerate()
                .map(|(position, one)| (&one.id, (position, one)))
                .collect(),
        };
        let mut placed = enums.placed(&|one| writer.enum_lines(one));
        placed.extend(tables.placed(&|one| writer.table_lines(one)));
        let relationship_nodes = nodes(SyntaxKind::Relationship);
        let last_relationship = relationship_nodes
            .iter()
            .rfind(|node| !self.changes.is_deleted(node.end))
            .map(|node| node.end);
        let mut following = groups.placed(&|one| writer.group_lines(one));
        following.extend(notes.placed(&|(position, one)| note_lines(*position, one)));

        let mut at_the_end: Vec<String> = Vec::new();
        self.place_blocks(placed, &mut at_the_end);
        if !new_relationships.is_empty() {
            let lines = self.changes.styled(&new_relationships, "", 0);
            match last_relationship {
                Some(end) => self.changes.insert_lines_after(end, &lines, end),
                None => at_the_end.push(lines),
            }
        }
        self.place_blocks(following, &mut at_the_end);
        self.changes.insert_blocks_at_the_end(&at_the_end);
    }

    /// Puts each block behind the one it follows; the others wait in `at_the_end`.
    fn place_blocks(&mut self, placed: Vec<PlacedLines>, at_the_end: &mut Vec<String>) {
        for (place, lines) in placed {
            let block = self.changes.styled(&lines, "", 0);
            match place {
                BlockPlace::After(end) => self.changes.insert_block_after(end, &block),
                BlockPlace::Before(start) => self.changes.insert_block_before(start, &block),
                BlockPlace::End => at_the_end.push(block),
            }
        }
    }
}

/// Where a new block goes.
#[derive(Clone, Copy)]
enum BlockPlace {
    /// Behind the block that ends here.
    After(usize),
    /// Before the block that starts here.
    Before(usize),
    /// Behind everything.
    End,
}

/// The lines of a new block with its place.
type PlacedLines = (BlockPlace, Vec<String>);

/// The objects of one kind and the blocks the text has of it.
struct NewBlocks<'schema, Object> {
    nodes: Vec<Range<usize>>,
    /// The ids of `nodes`.
    known: Vec<&'schema Id>,
    /// All objects as they are now, in order.
    objects: Vec<(&'schema Id, Object)>,
}

impl<Object> NewBlocks<'_, Object> {
    /// The lines of each new object with its place: beside the objects it stands between, else
    /// behind the last block of its kind.
    fn placed(&self, lines_of: &dyn Fn(&Object) -> Vec<String>) -> Vec<PlacedLines> {
        let places: HashMap<&Id, usize> = self
            .known
            .iter()
            .enumerate()
            .map(|(place, id)| (*id, place))
            .collect();
        let staying: Vec<Option<&Range<usize>>> = self
            .objects
            .iter()
            .map(|(id, _)| self.nodes.get(*places.get(id)?))
            .collect();
        let last_end = staying.iter().flatten().map(|node| node.end).max();
        let last_staying = staying.iter().rposition(Option::is_some);
        let first_staying = staying.iter().flatten().next();
        let mut placed = Vec::new();
        let mut end_before = None;
        for (number, (_, object)) in self.objects.iter().enumerate() {
            if let Some(node) = staying[number] {
                end_before = Some(node.end);
                continue;
            }
            let has_follower = last_staying.is_some_and(|last| number < last);
            let place = match (end_before, first_staying, last_end) {
                (Some(end), _, _) if has_follower => BlockPlace::After(end),
                (None, Some(first), _) => BlockPlace::Before(first.start),
                (_, _, Some(end)) => BlockPlace::After(end),
                _ => BlockPlace::End,
            };
            placed.push((place, lines_of(object)));
        }
        placed
    }
}
