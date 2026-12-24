//! Relationships, which a text has in three forms: a `ref` setting of a column, a `Ref` line and a
//! `Ref` block of several lines. Each is changed in the form it stands in. One that this form has
//! no words for (a `ref` setting has no name, color or actions) moves to a new `Ref`. A new one, or
//! one that has to move, stands where the diagram's setting says (CM-13).

use std::collections::{HashMap, HashSet};
use std::ops::Range;

use super::super::dbml_text::dbml_name;
use super::super::mapping::linked_ends;
use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_tree::NodeView;
use super::super::syntax_view::{
    EndpointSyntax, NamedSyntax, RelationshipLineSyntax, RelationshipSyntax, SettingSyntax,
    SyntaxView, SyntaxWithSettings, TableSyntax,
};
use super::super::write_dbml::{
    fits_in_column, present, referential_action_text, relationship_operator,
};
use super::Editing;
use super::columns::{SettingEdits, written_note};
use super::text_changes::bytes;
use crate::model::{CodeRelationships, Id, Relationship, RelationshipEnd, RelationshipKind};

/// The relationships that leave the place they are written at, or have none.
#[derive(Default)]
pub(super) struct MovedRelationships {
    /// The starts of the `ref` settings that go, by the table they are in.
    pub(super) settings_by_table: HashMap<Id, HashSet<usize>>,
    /// The relationships to write as a new `Ref` or `ref` setting.
    pub(super) to_write: HashSet<Id>,
    /// Those of them that were in a `Ref`, and stay in one whatever the setting.
    pub(super) from_blocks: HashSet<Id>,
}

/// What becomes of a relationship's place.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Fate {
    Stays,
    Goes,
    Changes,
}

/// A line of a `Ref` with what it said and what becomes of it.
struct FoundLine<'line, 'tree, 'run> {
    syntax: &'line RelationshipLineSyntax<'tree>,
    /// The relationship it says, with its left and right side; `None` when it says none.
    said: Option<(&'run Relationship, [RelationshipEnd; 2])>,
    fate: Fate,
}

/// Whether a comment stands in `node`, or above or behind it when it has lines of its own.
fn has_comment(node: NodeView) -> bool {
    node.all_tokens().any(|token| {
        matches!(
            token.kind,
            SyntaxKind::LineComment | SyntaxKind::BlockComment
        )
    })
}

/// The settings of a `Ref` as they are written, by name.
fn said_settings(relationship: &Relationship) -> [(&'static str, Option<String>); 4] {
    let action = |action| Option::map(action, |one| referential_action_text(one).to_owned());
    let color = present(relationship.color.as_ref());
    [
        ("delete", action(relationship.on_delete)),
        ("update", action(relationship.on_update)),
        ("color", color.map(str::to_owned)),
        ("note", written_note(&relationship.comment)),
    ]
}

fn is_same_relationship(first: &Relationship, second: &Relationship) -> bool {
    first.kind == second.kind
        && first.from == second.from
        && first.to == second.to
        && first.from_optional == second.from_optional
        && first.to_optional == second.to_optional
        && present(first.name.as_ref()) == present(second.name.as_ref())
        && said_settings(first) == said_settings(second)
}

fn is_many_to_one(relationship: &Relationship) -> bool {
    relationship.kind == RelationshipKind::ManyToOne
}

/// The relationship that links these columns.
type RelationshipsByColumns<'schema> =
    HashMap<Vec<(&'schema str, &'schema str)>, &'schema Relationship>;

impl<'run> Editing<'run> {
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

    /// The relationships of the text that do not stay as they are.
    fn fates(&self) -> HashMap<&'run Id, Fate> {
        let (before, after) = (self.before.schema, self.after.schema);
        // Most changes leave every relationship as it is.
        if before.relationships == after.relationships && self.to_write_anew.is_empty() {
            return HashMap::new();
        }
        let known = after.relationships.iter();
        let known: HashMap<&Id, &Relationship> = known.map(|one| (&one.id, one)).collect();
        let mut fates = HashMap::new();
        for one in &before.relationships {
            let new = known.get(&one.id).copied();
            let new = new.filter(|new| self.writer.relationship_line(new).is_some());
            let fate = match new {
                None => Fate::Goes,
                Some(new)
                    if is_same_relationship(one, new) && !self.to_write_anew.contains(&one.id) =>
                {
                    Fate::Stays
                }
                Some(_) => Fate::Changes,
            };
            if fate != Fate::Stays {
                fates.insert(&one.id, fate);
            }
        }
        fates
    }

    /// The relationship as it has to be, when its place can be edited.
    fn new_relationship(&self, id: &Id) -> Option<&'run Relationship> {
        let mut relationships = self.after.schema.relationships.iter();
        let is_editable = !self.to_write_anew.contains(id);
        relationships.find(|one| one.id == *id && is_editable)
    }

    /// Takes out the relationships that are gone and edits the changed ones. Gives those that
    /// have to move and the new ones.
    pub(super) fn edit_relationships(
        &mut self,
        tables: &[TableSyntax],
        blocks: &[RelationshipSyntax],
    ) -> MovedRelationships {
        let known = self.before.schema.relationships.iter();
        let known: HashSet<&Id> = known.map(|one| &one.id).collect();
        let new_ones = self.after.schema.relationships.iter().map(|one| &one.id);
        let mut moved = MovedRelationships {
            to_write: new_ones.filter(|id| !known.contains(id)).cloned().collect(),
            ..MovedRelationships::default()
        };
        let fates = self.fates();
        // A table that is written whole loses the `ref` settings in it.
        if fates.is_empty() && self.to_write_anew.is_empty() {
            return moved;
        }
        let before = self.before.schema;
        let by_columns = self.relationships_by_columns();
        let fate_of = |id: &Id| fates.get(id).copied().unwrap_or(Fate::Stays);
        for (syntax, table) in tables.iter().zip(&before.tables) {
            let is_whole = self.to_write_anew.contains(&table.id);
            for (column_syntax, column) in syntax.columns().zip(&table.columns) {
                let left = RelationshipEnd {
                    table_id: table.id.clone(),
                    column_ids: vec![column.id.clone()],
                };
                let settings = column_syntax.settings();
                for setting in settings.iter().filter(|setting| setting.name() == "ref") {
                    let Some((relationship, right)) =
                        self.said_by_setting(setting, &left, &by_columns)
                    else {
                        continue;
                    };
                    let id = &relationship.id;
                    let fate = fate_of(id);
                    let is_done = !is_whole
                        && match fate {
                            Fate::Stays => true,
                            Fate::Goes => false,
                            Fate::Changes => self.edit_ref_setting(setting, &left, &right, id),
                        };
                    if is_done {
                        continue;
                    }
                    if fate != Fate::Goes {
                        moved.to_write.insert(id.clone());
                    }
                    let gone_settings = moved.settings_by_table.entry(table.id.clone());
                    gone_settings
                        .or_default()
                        .insert(bytes(setting.range()).start);
                }
            }
        }
        for block in blocks {
            let lines: Vec<RelationshipLineSyntax> = block.lines().collect();
            let found: Vec<FoundLine> = lines
                .iter()
                .map(|syntax| {
                    let said = self.said_by_line(syntax, &by_columns);
                    let fate = said.as_ref().map(|(one, _)| fate_of(&one.id));
                    FoundLine {
                        syntax,
                        said,
                        fate: fate.unwrap_or(Fate::Stays),
                    }
                })
                .collect();
            if found.iter().any(|line| line.fate != Fate::Stays) {
                self.edit_relationship_block(block, &found, &mut moved);
            }
        }
        moved
    }

    fn relationships_by_columns(&self) -> RelationshipsByColumns<'run> {
        let relationships = self.before.schema.relationships.iter();
        relationships
            .map(|one| (linked_ends(&one.from, &one.to), one))
            .collect()
    }

    /// The relationship that a `ref` setting of the column `left` says, with its other side.
    fn said_by_setting(
        &self,
        setting: &SettingSyntax,
        left: &RelationshipEnd,
        by_columns: &RelationshipsByColumns<'run>,
    ) -> Option<(&'run Relationship, RelationshipEnd)> {
        let (_, endpoint) = setting.value()?.relationship()?;
        let right = self.end_of(&endpoint)?;
        let relationship = by_columns.get(&linked_ends(left, &right)).copied()?;
        Some((relationship, right))
    }

    /// The relationship that a line of a `Ref` says, with its left and right side.
    fn said_by_line(
        &self,
        line: &RelationshipLineSyntax,
        by_columns: &RelationshipsByColumns<'run>,
    ) -> Option<(&'run Relationship, [RelationshipEnd; 2])> {
        let ends = [
            self.end_of(&line.left_side()?)?,
            self.end_of(&line.right_side()?)?,
        ];
        let relationship = by_columns.get(&linked_ends(&ends[0], &ends[1])).copied()?;
        Some((relationship, ends))
    }

    /// Takes out the relationships that can stand where `code_relationships` says and do not, and
    /// gives them. One with a comment of its own stays, since the comment would go with it.
    pub(super) fn take_out_relationships(
        &mut self,
        tables: &[TableSyntax],
        blocks: &[RelationshipSyntax],
        code_relationships: CodeRelationships,
    ) -> MovedRelationships {
        let mut by_columns = self.relationships_by_columns();
        // Of a link written twice only the first shows, so both stay as they are written.
        for [from, to] in self.columns_linked_twice(tables, blocks) {
            by_columns.remove(&linked_ends(from, to));
        }
        let mut moved = MovedRelationships::default();
        if code_relationships == CodeRelationships::InColumn {
            for block in blocks {
                self.take_out_lines(block, &by_columns, &mut moved.to_write);
            }
            return moved;
        }
        for (syntax, table) in tables.iter().zip(&self.before.schema.tables) {
            for (column_syntax, column) in syntax.columns().zip(&table.columns) {
                let left = RelationshipEnd {
                    table_id: table.id.clone(),
                    column_ids: vec![column.id.clone()],
                };
                for setting in column_syntax.settings() {
                    let range = bytes(setting.range());
                    let has_comment =
                        has_comment(setting.syntax()) || self.changes.has_comment_beside(&range);
                    let is_movable = setting.name() == "ref" && !has_comment;
                    let said =
                        is_movable.then(|| self.said_by_setting(&setting, &left, &by_columns));
                    if let Some((relationship, _)) = said.flatten() {
                        moved.to_write.insert(relationship.id.clone());
                        let gone_settings = moved.settings_by_table.entry(table.id.clone());
                        gone_settings.or_default().insert(range.start);
                    }
                }
            }
        }
        moved
    }

    /// The sides of each relationship that the text says more than once.
    fn columns_linked_twice(
        &self,
        tables: &[TableSyntax],
        blocks: &[RelationshipSyntax],
    ) -> Vec<[&'run RelationshipEnd; 2]> {
        let by_columns = self.relationships_by_columns();
        let mut said: Vec<&Relationship> = Vec::new();
        for (syntax, table) in tables.iter().zip(&self.before.schema.tables) {
            for (column_syntax, column) in syntax.columns().zip(&table.columns) {
                let left = RelationshipEnd {
                    table_id: table.id.clone(),
                    column_ids: vec![column.id.clone()],
                };
                let settings = column_syntax.settings();
                let references = settings.iter().filter(|setting| setting.name() == "ref");
                said.extend(references.filter_map(|setting| {
                    let (relationship, _) = self.said_by_setting(setting, &left, &by_columns)?;
                    Some(relationship)
                }));
            }
        }
        let lines = blocks.iter().flat_map(RelationshipSyntax::lines);
        said.extend(lines.filter_map(|line| Some(self.said_by_line(&line, &by_columns)?.0)));
        let mut known = HashSet::new();
        said.retain(|one| !known.insert(&one.id));
        said.into_iter().map(|one| [&one.from, &one.to]).collect()
    }

    /// Takes the lines out of a `Ref` that a column's setting can say, and the whole `Ref` when
    /// none is left.
    fn take_out_lines(
        &mut self,
        block: &RelationshipSyntax,
        by_columns: &RelationshipsByColumns<'run>,
        taken: &mut HashSet<Id>,
    ) {
        // The settings of a block are those of all its lines.
        if !block.settings().is_empty() {
            return;
        }
        let mut lines = Vec::new();
        for line in block.lines() {
            let is_movable = line.settings().is_empty() && !has_comment(line.syntax());
            let said = is_movable.then(|| self.said_by_line(&line, by_columns));
            let relationship = said.flatten().map(|(relationship, _)| relationship);
            if let Some(relationship) = relationship.filter(|one| fits_in_column(one)) {
                lines.push((bytes(line.syntax().text_range()), &relationship.id));
            }
        }
        if lines.len() == block.lines().count() {
            if lines.is_empty() || has_comment(block.syntax()) {
                return;
            }
            self.changes
                .delete_lines(bytes(block.syntax().text_range()));
        } else {
            for (line, _) in &lines {
                self.changes.delete_lines(line.clone());
            }
        }
        taken.extend(lines.into_iter().map(|(_, id)| id.clone()));
    }

    /// Changes `ref: > users.id` on the column `left`. False, with nothing changed, when a setting
    /// cannot say the relationship.
    fn edit_ref_setting(
        &mut self,
        setting: &SettingSyntax,
        left: &RelationshipEnd,
        right: &RelationshipEnd,
        id: &Id,
    ) -> bool {
        let Some(new) = self.new_relationship(id) else {
            return false;
        };
        // Only many to one can be said from both sides.
        let is_turned = new.from != *left;
        let is_on_column = !is_turned || (new.to == *left && is_many_to_one(new));
        let value = setting.value().and_then(|value| value.relationship());
        let Some((operator, side)) = value.filter(|_| is_on_column && fits_in_column(new)) else {
            return false;
        };
        let new_operator = relationship_operator(new, is_turned);
        self.changes.replace(bytes(operator.range()), new_operator);
        self.edit_side(&side, right, if is_turned { &new.from } else { &new.to });
        true
    }

    /// Lets a side name other columns. While the table is the same, its name stays as written.
    fn edit_side(&mut self, side: &EndpointSyntax, old: &RelationshipEnd, new: &RelationshipEnd) {
        if old == new {
            return;
        }
        let range = bytes(side.range());
        let (table_name, _) = side.table_and_columns();
        let table_name = table_name.last().filter(|_| old.table_id == new.table_id);
        let (start, text) = match table_name {
            Some(name) => (bytes(name.range).end, self.writer.endpoint_columns(new)),
            None => (range.start, self.writer.endpoint(new)),
        };
        if let Some(text) = text {
            self.changes.replace(start..range.end, text);
        }
    }

    fn edit_relationship_block(
        &mut self,
        block: &RelationshipSyntax,
        lines: &[FoundLine],
        moved: &mut MovedRelationships,
    ) {
        if lines.iter().all(|line| line.fate == Fate::Goes) {
            let node = bytes(block.syntax().text_range());
            self.changes.delete_lines(node);
            return;
        }
        let is_alone = lines.len() == 1;
        let block_settings = block.settings();
        for (number, line) in lines.iter().enumerate() {
            let Some((old, ends)) = &line.said else {
                continue;
            };
            let new = match line.fate {
                Fate::Stays => continue,
                Fate::Goes => None,
                Fate::Changes => self.new_relationship(&old.id),
            };
            // The block's name is that of its first line, and its settings are those of all, so
            // no other line can take a name or leave a setting out.
            let can_say = |new: &&Relationship| {
                let has_free_name = number == 0 || present(new.name.as_ref()).is_none();
                let said = said_settings(old).into_iter().zip(said_settings(new));
                let mut cleared = said.filter(|((_, old), (_, new))| old != new && new.is_none());
                let is_in_block = |name: &str| block_settings.iter().any(|one| one.name() == name);
                is_alone || (has_free_name && !cleared.any(|((name, _), _)| is_in_block(name)))
            };
            if let Some(new) = new.filter(can_say) {
                self.edit_relationship_line(block, line.syntax, (old, ends), new);
            } else if is_alone {
                self.write_relationship_anew(bytes(block.range()), &old.id);
            } else {
                let node = bytes(line.syntax.syntax().text_range());
                self.changes.delete_lines(node);
                if line.fate == Fate::Changes {
                    moved.to_write.insert(old.id.clone());
                    moved.from_blocks.insert(old.id.clone());
                }
                if number == 0 {
                    self.edit_block_name(block, None);
                }
            }
        }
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

    /// Gives the block another name, or takes it away.
    fn edit_block_name(&mut self, block: &RelationshipSyntax, new_name: Option<&str>) {
        let new_name = new_name.map(dbml_name);
        match (block.name().map(|name| bytes(name.range())), new_name) {
            (Some(written), Some(name)) => self.changes.replace(written, name),
            (Some(written), None) => {
                let before = self.changes.text[..written.start].trim_end_matches([' ', '\t']);
                self.changes.replace(before.len()..written.end, "");
            }
            (None, Some(name)) => {
                let keyword_end = bytes(block.header_range()).end;
                self.changes.insert(keyword_end, format!(" {name}"));
            }
            (None, None) => {}
        }
    }

    fn edit_relationship_line(
        &mut self,
        block: &RelationshipSyntax,
        line: &RelationshipLineSyntax,
        (old, [left, right]): (&Relationship, &[RelationshipEnd; 2]),
        new: &Relationship,
    ) {
        let (Some(left_side), Some(operator), Some(right_side)) =
            (line.left_side(), line.operator(), line.right_side())
        else {
            return;
        };
        let new_name = present(new.name.as_ref());
        if present(old.name.as_ref()) != new_name {
            self.edit_block_name(block, new_name);
        }
        // Written from the side that leaves more of the line as it is.
        let same_sides = |first: &RelationshipEnd, second: &RelationshipEnd| {
            usize::from(first == left) + usize::from(second == right)
        };
        let is_turned_now = operator.sign() == Some(SyntaxKind::LessThan);
        let straight = same_sides(&new.from, &new.to);
        let turned = same_sides(&new.to, &new.from);
        let is_turned =
            is_many_to_one(new) && (turned > straight || (turned == straight && is_turned_now));
        let (new_left, new_right) = if is_turned {
            (&new.to, &new.from)
        } else {
            (&new.from, &new.to)
        };
        self.edit_side(&left_side, left, new_left);
        self.edit_side(&right_side, right, new_right);
        let new_operator = relationship_operator(new, is_turned);
        self.changes.replace(bytes(operator.range()), new_operator);

        let (block_settings, line_settings) = (block.settings(), line.settings());
        let mut in_block = SettingEdits::new(&block_settings);
        let mut in_line = SettingEdits::new(&line_settings);
        let is_alone = block.lines().count() == 1;
        for ((name, old), (_, new)) in said_settings(old).into_iter().zip(said_settings(new)) {
            if old == new {
                continue;
            }
            if new.is_none() {
                in_block.remove_where(|setting| setting.name() == name);
            }
            // A line's own setting wins over the block's.
            let is_in_block = is_alone && in_block.has(&[name]) && !in_line.has(&[name]);
            let edits = if is_in_block {
                &mut in_block
            } else {
                &mut in_line
            };
            edits.set_value(&mut self.changes, name, old, new);
        }
        let line_end = bytes(right_side.range()).end;
        in_line.make(&mut self.changes, line.syntax(), line_end);
        // Nothing is ever added here, so the place of a new list does not matter.
        in_block.make(&mut self.changes, block.syntax(), line_end);
    }
}
