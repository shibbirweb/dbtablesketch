//! What a good text changes in the document: the schema, the places of what came and went, and
//! the diagram's name and description. Applying one gives the change that takes it back, so an
//! undo step is one of these, turned around each time it is undone or redone.

use std::collections::{BTreeMap, HashMap, HashSet};

use super::{SchemaChange, TextStep};
use crate::model::{
    Check, Column, ColumnType, Diagram, GroupLayout, Id, Index, Layout, NoteLayout, Relationship,
    RelationshipLayout, SchemaSection, Table, TableLayout,
};

/// New places by object id; `None` takes the place away.
type Places<Place> = Vec<(Id, Option<Place>)>;

/// A change of places on the canvas.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct LayoutChange {
    /// Tables.
    pub tables: Places<TableLayout>,
    /// Groups.
    pub groups: Places<GroupLayout>,
    /// Notes.
    pub notes: Places<NoteLayout>,
    /// Relationships' lines.
    pub relationships: Places<RelationshipLayout>,
}

fn change_places<Place>(changes: Places<Place>, places: &mut BTreeMap<Id, Place>) -> Places<Place> {
    changes
        .into_iter()
        .map(|(id, place)| {
            let before = match place {
                Some(place) => places.insert(id.clone(), place),
                None => places.remove(&id),
            };
            (id, before)
        })
        .collect()
}

/// Takes away the places that the `removed` objects have in `places`.
fn without_removed<Place>(removed: &[Id], places: &BTreeMap<Id, Place>) -> Places<Place> {
    let with_place = removed.iter().filter(|id| places.contains_key(*id));
    with_place.map(|id| (id.clone(), None)).collect()
}

impl LayoutChange {
    /// The places a change of the schema takes away, and the lines it turns around. Called before
    /// the schema changes.
    pub fn following(change: &SchemaChange, schema: &SchemaSection, layout: &Layout) -> Self {
        let mut relationships = without_removed(&change.removed, &layout.relationships);
        for relationship in &change.set.relationships {
            let Some(line) = layout.relationships.get(&relationship.id) else {
                continue;
            };
            let mut known = schema.relationships.iter();
            if known.any(|known| known.id == relationship.id && is_turned(known, relationship)) {
                relationships.push((relationship.id.clone(), Some(turned_line(line.clone()))));
            }
        }
        Self {
            tables: without_removed(&change.removed, &layout.tables),
            groups: without_removed(&change.removed, &layout.groups),
            notes: without_removed(&change.removed, &layout.notes),
            relationships,
        }
    }

    /// Changes `layout` and gives the change that takes it back.
    pub fn apply(self, layout: &mut Layout) -> Self {
        Self {
            tables: change_places(self.tables, &mut layout.tables),
            groups: change_places(self.groups, &mut layout.groups),
            notes: change_places(self.notes, &mut layout.notes),
            relationships: change_places(self.relationships, &mut layout.relationships),
        }
    }
}

/// Whether `new` is `known` written from its other side.
fn is_turned(known: &Relationship, new: &Relationship) -> bool {
    known.from == new.to && known.to == new.from && known.from != known.to
}

/// The same line drawn from its other end.
fn turned_line(mut line: RelationshipLayout) -> RelationshipLayout {
    if let Some(route) = &mut line.route {
        std::mem::swap(&mut route.from_side, &mut route.to_side);
        route.vertical_xs.reverse();
        route.horizontal_ys.reverse();
    }
    line
}

/// A change of the document.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct DocumentChange {
    /// The database objects.
    pub schema: SchemaChange,
    /// Their places.
    pub layout: LayoutChange,
    /// The diagram's new name.
    pub name: Option<String>,
    /// The diagram's new description.
    pub description: Option<String>,
}

impl DocumentChange {
    /// Changes `document` and gives the change that takes it back.
    pub fn apply(self, document: &mut Diagram) -> Self {
        let replace =
            |new: Option<String>, text: &mut String| new.map(|new| std::mem::replace(text, new));
        Self {
            schema: self.schema.apply(&mut document.schema),
            layout: self.layout.apply(&mut document.layout),
            name: replace(self.name, &mut document.name),
            description: replace(self.description, &mut document.description),
        }
    }
}

/// An undo step of code mode, ready for its next turn: undo while it is on the undo stack, redo
/// while it is on the other.
#[derive(Debug)]
pub struct CodeStep {
    /// What the turn does to the document.
    pub change: DocumentChange,
    /// The step's edits of the text.
    pub text: TextStep,
}

/// The ids `change` touches, for the `changed` event: every object that is new, changed or gone,
/// the parts of its tables that are, and the tables that show a changed enum. Called before the
/// schema changes.
pub fn touched_ids(change: &SchemaChange, schema: &SchemaSection) -> Vec<Id> {
    let mut touched = Vec::new();
    let changed_ids: HashSet<&Id> = change
        .set_ids()
        .into_iter()
        .chain(&change.removed)
        .collect();
    let mut new_tables: HashMap<&Id, &Table> = HashMap::new();
    new_tables.extend(change.set.tables.iter().map(|table| (&table.id, table)));
    let shows_changed_enum = |table: &Table| {
        table.columns.iter().any(|column| {
            matches!(&column.column_type, ColumnType::NamedEnum { enum_id, .. } if changed_ids.contains(enum_id))
        })
    };
    for table in &schema.tables {
        if changed_ids.contains(&table.id) {
            touched.push(table.id.clone());
            touch_parts(Some(table), new_tables.remove(&table.id), &mut touched);
        } else if shows_changed_enum(table) {
            touched.push(table.id.clone());
        }
    }
    for table in &change.set.tables {
        if new_tables.contains_key(&table.id) {
            touched.push(table.id.clone());
            touch_parts(None, Some(table), &mut touched);
        }
    }
    let table_ids: HashSet<Id> = touched.iter().cloned().collect();
    let others = change.set_ids().into_iter().chain(&change.removed);
    touched.extend(others.filter(|id| !table_ids.contains(*id)).cloned());
    touched
}

/// Adds the columns, indexes and checks that differ between what a table was and what it is.
fn touch_parts(before: Option<&Table>, after: Option<&Table>, touched: &mut Vec<Id>) {
    let mut known: HashMap<&Id, TablePart<'_>> = HashMap::new();
    if let Some(before) = before {
        for_each_part(before, &mut |id, part| {
            known.insert(id, part);
        });
    }
    if let Some(after) = after {
        for_each_part(after, &mut |id, part| {
            if known.remove(id).as_ref() != Some(&part) {
                touched.push(id.clone());
            }
        });
    }
    if let Some(before) = before {
        for_each_part(before, &mut |id, _| {
            if known.contains_key(id) {
                touched.push(id.clone());
            }
        });
    }
}

/// A part of a table, to compare it with what it was.
#[derive(PartialEq)]
enum TablePart<'table> {
    Column(&'table Column),
    Index(&'table Index),
    Check(&'table Check),
}

fn for_each_part<'table>(
    table: &'table Table,
    visit: &mut dyn FnMut(&'table Id, TablePart<'table>),
) {
    for column in &table.columns {
        visit(&column.id, TablePart::Column(column));
        for check in &column.checks {
            visit(&check.id, TablePart::Check(check));
        }
    }
    for index in &table.indexes {
        visit(&index.id, TablePart::Index(index));
    }
    for check in &table.checks {
        visit(&check.id, TablePart::Check(check));
    }
}
