//! The blocks beside the tables: relationships, enums, groups and sticky notes, and the places of
//! new blocks.

use std::collections::{HashMap, HashSet};
use std::ops::Range;

use super::super::dbml_text::{dbml_name, dbml_string};
use super::super::mapping::linked_ends;
use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_tree::{NodeView, SyntaxNode};
use super::super::syntax_view::{
    EndpointSyntax, EnumSyntax, NamedSyntax, RelationshipSyntax, StickyNoteSyntax, SyntaxView,
    SyntaxWithSettings, TableGroupSyntax, TableSyntax, blocks_at_the_top,
};
use super::super::write_dbml::{note_lines, present};
use super::Editing;
use super::columns::SettingEdits;
use super::tables::{BodyPlace, ObjectLine, arrange_lines};
use super::text_changes::bytes;
use crate::model::{Enum, Group, Id, Note, Relationship, RelationshipEnd};

/// The relationships that leave the place they are written at.
#[derive(Default)]
pub(super) struct MovedRelationships {
    /// The starts of the `ref` settings that go, by the table they are in.
    pub(super) settings_by_table: HashMap<Id, HashSet<usize>>,
    /// The relationships to write as a new `Ref`.
    to_write: HashSet<Id>,
}

/// What becomes of a relationship's place.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Fate {
    Stays,
    Goes,
    Changes,
}

fn is_same_relationship(first: &Relationship, second: &Relationship) -> bool {
    first.kind == second.kind
        && first.from == second.from
        && first.to == second.to
        && first.from_optional == second.from_optional
        && first.to_optional == second.to_optional
        && first.on_delete == second.on_delete
        && first.on_update == second.on_update
        && first.comment == second.comment
        && present(first.name.as_ref()) == present(second.name.as_ref())
        && present(first.color.as_ref()) == present(second.color.as_ref())
}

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

/// The id of the relationship that links these columns.
type RelationshipIds<'schema> = HashMap<Vec<(&'schema str, &'schema str)>, &'schema Relationship>;

impl Editing<'_> {
    /// The table and columns an endpoint means before the change.
    fn end_of(&self, endpoint: &EndpointSyntax) -> Option<RelationshipEnd> {
        let (table_name, columns) = endpoint.table_and_columns();
        let table = self.before.named_table(&table_name)?;
        let column_ids = columns
            .iter()
            .map(|written| {
                let mut columns = table.columns.iter();
                let column = columns.find(|column| column.name == written.text);
                column.map(|column| column.id.clone())
            })
            .collect::<Option<Vec<Id>>>()?;
        Some(RelationshipEnd {
            table_id: table.id.clone(),
            column_ids,
        })
    }

    fn fate_of(&self, relationship: &Relationship) -> Fate {
        let mut relationships = self.after.schema.relationships.iter();
        let new = relationships.find(|found| found.id == relationship.id);
        match new.filter(|new| self.writer.relationship_line(new).is_some()) {
            None => Fate::Goes,
            Some(new)
                if is_same_relationship(relationship, new)
                    && !self.to_write_anew.contains(&relationship.id) =>
            {
                Fate::Stays
            }
            Some(_) => Fate::Changes,
        }
    }

    /// Takes out the relationships that are gone and writes the changed ones anew, in their place
    /// when it is a line of their own.
    pub(super) fn edit_relationships(
        &mut self,
        tables: &[TableSyntax],
        blocks: &[RelationshipSyntax],
    ) -> MovedRelationships {
        let mut moved = MovedRelationships::default();
        // Most changes leave every relationship as it is.
        let fates: HashMap<&Id, Fate> = if self.before.schema.relationships
            == self.after.schema.relationships
            && self.to_write_anew.is_empty()
        {
            HashMap::new()
        } else {
            let known = self.after.schema.relationships.iter();
            let known: HashMap<&Id, &Relationship> = known.map(|one| (&one.id, one)).collect();
            let relationships = self.before.schema.relationships.iter();
            relationships
                .map(|one| {
                    let is_untouched =
                        known.get(&one.id) == Some(&one) && !self.to_write_anew.contains(&one.id);
                    let fate = if is_untouched {
                        Fate::Stays
                    } else {
                        self.fate_of(one)
                    };
                    (&one.id, fate)
                })
                .collect()
        };
        let has_whole_table = !self.to_write_anew.is_empty();
        if !has_whole_table && fates.values().all(|fate| *fate == Fate::Stays) {
            return moved;
        }
        let relationships = self.before.schema.relationships.iter();
        let ids: RelationshipIds = relationships
            .map(|one| (linked_ends(&one.from, &one.to), one))
            .collect();
        let find = |left: &RelationshipEnd, right: &RelationshipEnd| {
            ids.get(&linked_ends(left, right)).copied()
        };
        for (syntax, table) in tables.iter().zip(&self.before.schema.tables) {
            let is_whole = self.to_write_anew.contains(&table.id);
            for (column_syntax, column) in syntax.columns().zip(&table.columns) {
                let left = RelationshipEnd {
                    table_id: table.id.clone(),
                    column_ids: vec![column.id.clone()],
                };
                let settings = column_syntax.settings();
                for setting in settings.iter().filter(|setting| setting.name() == "ref") {
                    let value = setting.value().and_then(|value| value.relationship());
                    let right = value.and_then(|(_, endpoint)| self.end_of(&endpoint));
                    let Some(relationship) = right.and_then(|right| find(&left, &right)) else {
                        continue;
                    };
                    let fate = fates.get(&relationship.id).copied().unwrap_or(Fate::Stays);
                    if fate == Fate::Changes || (is_whole && fate != Fate::Goes) {
                        moved.to_write.insert(relationship.id.clone());
                    } else if fate == Fate::Stays {
                        continue;
                    }
                    moved
                        .settings_by_table
                        .entry(table.id.clone())
                        .or_default()
                        .insert(bytes(setting.range()).start);
                }
            }
        }
        for block in blocks {
            let lines: Vec<_> = block.lines().collect();
            let line_fates: Vec<(Fate, Option<&Relationship>)> = lines
                .iter()
                .map(|line| {
                    let ends = line.left_side().zip(line.right_side());
                    let ends = ends.and_then(|(left, right)| {
                        Some((self.end_of(&left)?, self.end_of(&right)?))
                    });
                    let relationship = ends.and_then(|(left, right)| find(&left, &right));
                    let fate = relationship.and_then(|one| fates.get(&one.id));
                    (fate.copied().unwrap_or(Fate::Stays), relationship)
                })
                .collect();
            let node = bytes(block.syntax().text_range());
            if let [(Fate::Changes, Some(relationship))] = line_fates[..] {
                self.write_relationship_anew(bytes(block.range()), &relationship.id);
            } else if line_fates.iter().all(|(fate, _)| *fate == Fate::Goes)
                && !line_fates.is_empty()
            {
                self.changes.delete_lines(node);
            } else {
                for (line, (fate, relationship)) in lines.iter().zip(line_fates) {
                    if fate == Fate::Stays {
                        continue;
                    }
                    self.changes.delete_lines(bytes(line.syntax().text_range()));
                    if fate == Fate::Changes {
                        moved
                            .to_write
                            .extend(relationship.map(|relationship| relationship.id.clone()));
                    }
                }
            }
        }
        moved
    }

    fn write_relationship_anew(&mut self, range: Range<usize>, id: &Id) {
        let mut relationships = self.after.schema.relationships.iter();
        let line = relationships
            .find(|one| one.id == *id)
            .and_then(|one| self.writer.relationship_line(one));
        if let Some(line) = line {
            self.changes.replace(range, line);
        }
    }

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

    /// An enum of which only the name changed is edited; any other change writes it anew.
    fn edit_enum(&mut self, syntax: &EnumSyntax, before: &Enum) {
        let mut enums = self.after.schema.enums.iter();
        let Some(after) = enums.find(|found| found.id == before.id) else {
            self.changes
                .delete_lines(bytes(syntax.syntax().text_range()));
            return;
        };
        let is_same_inside = before.values == after.values && before.comment == after.comment;
        if !is_same_inside || self.to_write_anew.contains(&before.id) {
            let lines = self.writer.enum_lines(after);
            self.write_block_anew(bytes(syntax.range()), &lines);
        } else if let Some(name) = syntax.name() {
            self.edit_qualified_name(
                &name.written_parts(),
                (before.schema_id.as_ref(), &before.name),
                (after.schema_id.as_ref(), &after.name),
            );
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
        if before.name != after.name
            && let (Some(name), Some(new_name)) = (syntax.name(), present(after.name.as_ref()))
        {
            self.changes
                .replace(bytes(name.range()), dbml_name(new_name));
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
