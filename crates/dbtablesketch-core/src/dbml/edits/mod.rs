//! Changes a text so that it says what the diagram has now, a few letters at a time (CM-04): the
//! schema the text reads to is compared with the diagram's, object by object and by id, and each
//! difference is an edit where the object stands. Everything else stays byte for byte.
//!
//! `tables.rs`, `columns.rs`, `table_parts.rs` and `records.rs` know what is in a table,
//! `relationships.rs` and `other_objects.rs` the blocks beside them, `names.rs` the places that name something else, and
//! `text_changes.rs` lines and lists. After the edits the text is read again; an object that does
//! not say what it should is then written anew, and at last the whole text (`follow_schema`).

mod columns;
#[cfg(test)]
pub(crate) mod every_operation_tests;
mod names;
#[cfg(test)]
mod object_tests;
mod other_objects;
mod records;
mod references;
#[cfg(test)]
mod relationship_place_tests;
mod relationships;
mod table_parts;
mod tables;
#[cfg(test)]
mod tests;
mod text_changes;

use std::collections::{HashMap, HashSet};

use super::diagnostics::{Diagnostic, Severity, diagnose};
use super::mapping::{ProjectDetails, map_to_schema};
use super::matching::keep_known_objects;
use super::parser::{ParsedText, parse};
use super::reread::KnownText;
use super::syntax_tree::NodeView;
use super::syntax_view::{
    EnumSyntax, RelationshipSyntax, StickyNoteSyntax, TableGroupSyntax, TableSyntax,
    blocks_at_the_top,
};
use super::write_dbml::{DbmlWriter, settle_key_columns, write_dbml_as};
use crate::model::{CodeRelationships, Dialect, Id, SchemaSection, Table};
use text_changes::TextChanges;

use relationships::MovedRelationships;

pub(super) use names::Names;
pub use text_changes::TextReplacement;
pub(super) use text_changes::{bytes, line_end_of, replaced};

/// A text with what it says.
#[derive(Debug)]
pub struct ReadText {
    /// The text itself.
    pub text: String,
    parsed: ParsedText,
    /// Whether the mapping left something out or changed it.
    has_problems: bool,
    /// The schema it says, with the ids of the diagram it was compared with.
    pub schema: SchemaSection,
    /// What its first `Project` says.
    pub project: Option<ProjectDetails>,
    /// What to tell about it.
    pub diagnostics: Vec<Diagnostic>,
}

impl ReadText {
    /// Reads a text. What `known` has too keeps its id.
    pub fn new(
        text: String,
        dialect: Dialect,
        known: &SchemaSection,
        new_id: &mut dyn FnMut() -> Id,
    ) -> Self {
        let parsed = parse(&text);
        let mapped = map_to_schema(&parsed, dialect);
        let diagnostics = diagnose(&text, &parsed, &mapped, dialect);
        Self {
            schema: keep_known_objects(mapped.schema, known, new_id),
            project: mapped.project,
            has_problems: !mapped.problems.is_empty(),
            text,
            parsed,
            diagnostics,
        }
    }

    /// Whether the text has a mistake.
    pub fn has_errors(&self) -> bool {
        let mut diagnostics = self.diagnostics.iter();
        diagnostics.any(|found| found.severity == Severity::Error)
    }

    /// What an edit of this text is read with; `None` when that takes the whole text.
    pub fn known_text(&self, dialect: Dialect) -> Option<KnownText> {
        KnownText::new(
            &self.text,
            dialect,
            &self.parsed,
            self.has_problems,
            &self.diagnostics,
        )
    }

    /// The same text compared with another schema.
    fn matched_with(
        self,
        dialect: Dialect,
        known: &SchemaSection,
        new_id: &mut dyn FnMut() -> Id,
    ) -> Self {
        let mapped = map_to_schema(&self.parsed, dialect);
        Self {
            schema: keep_known_objects(mapped.schema, known, new_id),
            ..self
        }
    }

    /// Whether each object of the schema has its place in the text: only then can one be changed
    /// alone. A name that stands twice is a mistake but has its place.
    fn has_every_place(&self) -> bool {
        let root = &self.parsed.tree;
        let schema = &self.schema;
        self.parsed.problems.is_empty()
            && blocks_at_the_top::<EnumSyntax>(root).count() == schema.enums.len()
            && blocks_at_the_top::<TableGroupSyntax>(root).count() == schema.groups.len()
            && blocks_at_the_top::<StickyNoteSyntax>(root).count() == schema.notes.len()
            && blocks_at_the_top::<TableSyntax>(root).count() == schema.tables.len()
            && blocks_at_the_top::<TableSyntax>(root)
                .zip(&schema.tables)
                .all(|(syntax, table)| {
                    syntax.columns().count() == table.columns.len()
                        && syntax.indexes().count() == table.indexes.len()
                })
    }
}

/// A text that follows its diagram.
#[derive(Debug)]
pub struct FollowedText {
    /// The new text, read.
    pub read: ReadText,
    /// How the old text became the new one: each list belongs to the text the one before it made.
    pub edits: Vec<Vec<TextReplacement>>,
    /// How many objects were written anew because their edits did not say what they should.
    pub rewritten_objects: usize,
    /// Whether the whole text was written anew, so its comments are gone.
    pub is_written_again: bool,
}

/// Makes `read` say what `schema` has, and its `Project` the name and note of `project`; what is
/// `None` there stays as it is written. A new relationship goes where `code_relationships` says; one
/// that is there keeps its form. Gives `None` when the text cannot be edited: it has a mistake in
/// its syntax, or an object without a place.
pub fn follow_schema(
    read: ReadText,
    schema: &SchemaSection,
    project: &ProjectDetails,
    dialect: Dialect,
    code_relationships: CodeRelationships,
    new_id: &mut dyn FnMut() -> Id,
) -> Option<FollowedText> {
    if !read.has_every_place() {
        return None;
    }
    let mut followed = FollowedText {
        read,
        edits: Vec::new(),
        rewritten_objects: 0,
        is_written_again: false,
    };
    // First the smallest edits, then the objects these do not bring in line written anew.
    let mut to_write_anew = HashSet::new();
    let mut follow_again: Option<FollowedText> = None;
    for _ in 0..2 {
        if !followed.read.has_every_place() {
            break;
        }
        let edits = edit_objects(
            &followed.read,
            schema,
            project,
            code_relationships,
            &to_write_anew,
        );
        followed.rewritten_objects = to_write_anew.len();
        followed.read = if edits.is_empty() {
            followed.read.matched_with(dialect, schema, new_id)
        } else {
            let old_text = &followed.read.text;
            let text = replaced(old_text, 0..old_text.len(), &edits);
            followed.edits.push(edits);
            ReadText::new(text, dialect, schema, new_id)
        };
        let has_errors = followed.read.has_errors();
        to_write_anew = differing_ids(&followed.read.schema, schema);
        if !has_errors && to_write_anew.is_empty() {
            return Some(followed);
        }
        if follow_again.is_none() && followed.read.has_every_place() {
            follow_again = Some(FollowedText {
                read: ReadText::new(followed.read.text.clone(), dialect, schema, new_id),
                edits: followed.edits.clone(),
                rewritten_objects: 0,
                is_written_again: false,
            });
        }
        if to_write_anew.is_empty() {
            break;
        }
    }
    let whole_text = write_dbml_as(schema, code_relationships);
    let whole_text = ReadText::new(whole_text, dialect, schema, new_id);
    let is_said = !whole_text.has_errors() && differing_ids(&whole_text.schema, schema).is_empty();
    match follow_again {
        // The diagram has what no text says (two tables with one name), so writing it anew would
        // lose the comments for nothing.
        Some(edited) if !is_said => Some(edited),
        _ => {
            let old_text = &followed.read.text;
            followed.edits.push(vec![TextReplacement {
                range: 0..old_text.len(),
                insert: whole_text.text.clone(),
            }]);
            followed.read = whole_text;
            followed.is_written_again = true;
            Some(followed)
        }
    }
}

/// Moves every relationship of a text that follows its diagram to the place `code_relationships`
/// says (CM-13.4). One that a column's setting cannot say, or that has a comment of its own, stays
/// where it is, and so does every other line. When the moved text would say something else, nothing
/// moves.
pub fn move_relationships(
    mut followed: FollowedText,
    dialect: Dialect,
    code_relationships: CodeRelationships,
    new_id: &mut dyn FnMut() -> Id,
) -> FollowedText {
    let read = &followed.read;
    if read.has_errors() || !read.has_every_place() {
        return followed;
    }
    let edits = edit_relationships_alone(read, code_relationships);
    if edits.is_empty() {
        return followed;
    }
    let text = replaced(&read.text, 0..read.text.len(), &edits);
    let moved = ReadText::new(text, dialect, &read.schema, new_id);
    if !moved.has_errors() && differing_ids(&moved.schema, &read.schema).is_empty() {
        followed.read = moved;
        followed.edits.push(edits);
    }
    followed
}

/// The writer's lines of a table with what a text can say of its keys.
fn said_table_lines(writer: &DbmlWriter, table: &Table) -> Vec<String> {
    let mut table = table.clone();
    settle_key_columns(&mut table);
    writer.table_lines(&table)
}

/// The ids of the objects that `read` and `schema` do not say in the same words. The order of the
/// blocks says nothing.
pub fn differing_ids(read: &SchemaSection, schema: &SchemaSection) -> HashSet<Id> {
    let mut differing = HashSet::new();
    let (read_names, names) = (Names::new(read), Names::new(schema));
    let read_writer = DbmlWriter::new(read);
    let writer = DbmlWriter::new(schema);
    let enums: HashMap<&Id, _> = schema.enums.iter().map(|one| (&one.id, one)).collect();
    let mut known_ids: HashSet<&Id> = HashSet::new();
    for found in &read.enums {
        known_ids.insert(&found.id);
        let is_same = enums.get(&found.id).is_some_and(|one| {
            read_names.schema_name(found.schema_id.as_ref())
                == names.schema_name(one.schema_id.as_ref())
                && (*one == found || read_writer.enum_lines(found) == writer.enum_lines(one))
        });
        if !is_same {
            differing.insert(found.id.clone());
        }
    }
    for found in &read.tables {
        known_ids.insert(&found.id);
        let table = names.table(&found.id);
        let is_same = table.is_some_and(|table| {
            read_names.schema_name(found.schema_id.as_ref())
                == names.schema_name(table.schema_id.as_ref())
                && (table == found
                    || read_writer.table_lines(found) == said_table_lines(&writer, table))
        });
        if !is_same {
            differing.insert(found.id.clone());
        }
        let group_id = table.and_then(|table| table.group_id.as_ref());
        if table.is_some() && found.group_id.as_ref() != group_id {
            differing.extend(
                [found.group_id.as_ref(), group_id]
                    .into_iter()
                    .flatten()
                    .cloned(),
            );
        }
    }
    let relationships: HashMap<&Id, _> = schema
        .relationships
        .iter()
        .map(|one| (&one.id, one))
        .collect();
    for found in &read.relationships {
        known_ids.insert(&found.id);
        let is_same = relationships.get(&found.id).is_some_and(|one| {
            *one == found || read_writer.relationship_line(found) == writer.relationship_line(one)
        });
        if !is_same {
            differing.insert(found.id.clone());
        }
    }
    let groups: HashMap<&Id, _> = schema.groups.iter().map(|one| (&one.id, one)).collect();
    for found in &read.groups {
        known_ids.insert(&found.id);
        let is_same = groups
            .get(&found.id)
            .is_some_and(|one| other_objects::is_same_group(found, one));
        if !is_same {
            differing.insert(found.id.clone());
        }
    }
    let notes: HashMap<&Id, _> = schema.notes.iter().map(|one| (&one.id, one)).collect();
    for found in &read.notes {
        known_ids.insert(&found.id);
        let is_same = notes
            .get(&found.id)
            .is_some_and(|one| other_objects::is_same_note(found, one));
        if !is_same {
            differing.insert(found.id.clone());
        }
    }
    let ids = schema.enums.iter().map(|one| &one.id);
    let ids = ids.chain(schema.tables.iter().map(|one| &one.id));
    // A relationship of a table that is gone has no line.
    let written = schema
        .relationships
        .iter()
        .filter(|one| writer.relationship_line(one).is_some());
    let ids = ids.chain(written.map(|one| &one.id));
    let ids = ids.chain(schema.groups.iter().map(|one| &one.id));
    let ids = ids.chain(schema.notes.iter().map(|one| &one.id));
    differing.extend(ids.filter(|id| !known_ids.contains(id)).cloned());
    differing
}

/// What the edits of every kind of object need.
struct Editing<'run> {
    changes: TextChanges<'run>,
    /// What the text says now.
    before: Names<'run>,
    /// What it has to say.
    after: Names<'run>,
    before_writer: DbmlWriter<'run>,
    writer: DbmlWriter<'run>,
    /// The objects to write anew in place of changing their words.
    to_write_anew: &'run HashSet<Id>,
}

impl<'run> Editing<'run> {
    fn new(
        read: &'run ReadText,
        schema: &'run SchemaSection,
        to_write_anew: &'run HashSet<Id>,
    ) -> Self {
        Self {
            changes: TextChanges::new(&read.text, indentation_unit(read)),
            before: Names::new(&read.schema),
            after: Names::new(schema),
            before_writer: DbmlWriter::new(&read.schema),
            writer: DbmlWriter::new(schema),
            to_write_anew,
        }
    }

    /// Lets the writer have the relationships of `moved` where the setting says.
    fn write_moved(&mut self, moved: &MovedRelationships, code_relationships: CodeRelationships) {
        if code_relationships == CodeRelationships::InColumn {
            let relationships = self.after.schema.relationships.iter();
            self.writer.write_in_columns(relationships.filter(|one| {
                moved.to_write.contains(&one.id) && !moved.from_blocks.contains(&one.id)
            }));
        }
    }
}

/// What one level of indentation is in the text: that of the first line in a block.
fn indentation_unit(read: &ReadText) -> String {
    let changes = TextChanges::new(&read.text, String::new());
    let root = NodeView::new(&read.parsed.tree);
    for block in root.children() {
        let lines = block
            .children()
            .filter(|child| child.kind() == super::syntax_kind::SyntaxKind::Body)
            .flat_map(NodeView::children);
        for line in lines {
            let start = bytes(line.text_range()).start;
            let indentation = changes.indentation_at(start);
            if changes.is_first_on_line(start) && !indentation.is_empty() {
                let of_block = changes.indentation_at(bytes(block.text_range()).start);
                let unit = indentation.strip_prefix(of_block).unwrap_or(indentation);
                if !unit.is_empty() {
                    return unit.to_owned();
                }
            }
        }
    }
    "  ".to_owned()
}

/// The edits that move the relationships and change nothing they say.
fn edit_relationships_alone(
    read: &ReadText,
    code_relationships: CodeRelationships,
) -> Vec<TextReplacement> {
    let nothing = HashSet::new();
    let mut editing = Editing::new(read, &read.schema, &nothing);
    let root = &read.parsed.tree;
    let tables: Vec<TableSyntax> = blocks_at_the_top(root).collect();
    let blocks: Vec<RelationshipSyntax> = blocks_at_the_top(root).collect();
    let moved = editing.take_out_relationships(&tables, &blocks, code_relationships);
    editing.write_moved(&moved, code_relationships);
    editing.edit_tables(root, &tables, &moved);
    editing.add_blocks(root, &moved);
    editing.changes.finish()
}

/// The edits that make each object say what `schema` has. The objects in `to_write_anew` are
/// written whole.
fn edit_objects(
    read: &ReadText,
    schema: &SchemaSection,
    project: &ProjectDetails,
    code_relationships: CodeRelationships,
    to_write_anew: &HashSet<Id>,
) -> Vec<TextReplacement> {
    let mut editing = Editing::new(read, schema, to_write_anew);
    let root = &read.parsed.tree;
    let tables: Vec<TableSyntax> = blocks_at_the_top(root).collect();
    let relationships: Vec<RelationshipSyntax> = blocks_at_the_top(root).collect();
    if !editing.after.are_as_in(&editing.before) {
        editing.follow_names(root, &tables, &relationships);
    }
    // A relationship can stand on a column, so both have to know which ones go.
    let moved = editing.edit_relationships(&tables, &relationships);
    editing.write_moved(&moved, code_relationships);
    editing.edit_tables(root, &tables, &moved);
    editing.edit_other_objects(root);
    editing.edit_project(root, project);
    editing.add_blocks(root, &moved);
    editing.changes.finish()
}
