//! Keeps what a diagram already has when its text is read again (CM-03.4): the ids of the objects
//! that are still there, so their places on the canvas stay, and what DBML cannot say about them
//! (D32 of the dbml-parser plan).
//!
//! The mapping gives every object an id of its own (`dbml-1`). Here each object gets the id of the
//! one it was before, or a new one, and every place that names an id follows.

mod kept_details;
mod objects;

use std::collections::{HashMap, HashSet};

use super::mapping::linked_columns;
use crate::model::{ColumnType, Id, IndexPart, Relationship, SchemaSection, Table};
use kept_details::{
    generated_note_name, keep_identity, keep_note_details, keep_part_lengths, keep_schemas,
    return_checks_to_columns,
};
use objects::{
    Pairing, checks_in_order, expression_text, index_shape, names_alone, names_of_one,
    pair_by_name, present, qualified_names,
};

/// The final id of every object the mapping made.
struct FinalIds<'caller> {
    by_mapped_id: HashMap<Id, Id>,
    new_id: &'caller mut dyn FnMut() -> Id,
}

impl FinalIds<'_> {
    /// Gives an object the id it had, or a new one.
    fn give(&mut self, id: &mut Id, previous_id: Option<&Id>) {
        let final_id = previous_id.cloned().unwrap_or_else(|| (self.new_id)());
        let mapped_id = std::mem::replace(id, final_id.clone());
        self.by_mapped_id.insert(mapped_id, final_id);
    }

    /// Points a reference at the final id of the object it names.
    fn follow(&self, id: &mut Id) {
        if let Some(final_id) = self.by_mapped_id.get(id) {
            id.clone_from(final_id);
        }
    }
}

/// How many objects have an id, but for checks, which are few.
fn count_of_ids(schema: &SchemaSection) -> usize {
    let in_tables = schema.tables.iter();
    let in_tables = in_tables.map(|table| 1 + table.columns.len() + table.indexes.len());
    in_tables.sum::<usize>()
        + schema.schemas.len()
        + schema.enums.len()
        + schema.relationships.len()
        + schema.groups.len()
        + schema.notes.len()
}

/// The object of `previous` at this place, if there is one.
fn at_place<Known>(previous: &[Known], place: Option<usize>) -> Option<&Known> {
    previous.get(place?)
}

/// `mapped`, a schema just read from a text, with the ids that `previous` has for the same
/// objects and ids from `new_id` for all others. What DBML cannot say stays as in `previous`.
///
/// An object is the same when its name is, with its schema or table; or when it stands in the same
/// place of a list in which only its name changed.
pub fn keep_known_objects(
    mut mapped: SchemaSection,
    previous: &SchemaSection,
    new_id: &mut dyn FnMut() -> Id,
) -> SchemaSection {
    let schema_places = pair_by_name(
        &names_alone(mapped.schemas.iter().map(|namespace| &*namespace.name)),
        &names_alone(previous.schemas.iter().map(|namespace| &*namespace.name)),
        false,
    );
    let enum_places = pair_by_name(
        &qualified_names(&mapped.schemas, &mapped.enums),
        &qualified_names(&previous.schemas, &previous.enums),
        true,
    );
    let table_places = pair_by_name(
        &qualified_names(&mapped.schemas, &mapped.tables),
        &qualified_names(&previous.schemas, &previous.tables),
        true,
    );
    let group_places = pair_by_name(
        &names_alone(mapped.groups.iter().map(|group| &*group.name)),
        &names_alone(previous.groups.iter().map(|group| &*group.name)),
        true,
    );

    let mut ids = FinalIds {
        by_mapped_id: HashMap::with_capacity(count_of_ids(&mapped)),
        new_id,
    };
    for (namespace, place) in mapped.schemas.iter_mut().zip(schema_places) {
        let known = at_place(&previous.schemas, place);
        ids.give(&mut namespace.id, known.map(|known| &known.id));
    }
    for (group, place) in mapped.groups.iter_mut().zip(group_places) {
        let known = at_place(&previous.groups, place);
        ids.give(&mut group.id, known.map(|known| &known.id));
    }
    for (named_enum, place) in mapped.enums.iter_mut().zip(&enum_places) {
        let known = at_place(&previous.enums, *place);
        ids.give(&mut named_enum.id, known.map(|known| &known.id));
        if let Some(schema_id) = &mut named_enum.schema_id {
            ids.follow(schema_id);
        }
    }
    for (table, place) in mapped.tables.iter_mut().zip(&table_places) {
        keep_table(table, at_place(&previous.tables, *place), &mut ids);
    }
    keep_relationship_ids(&mut mapped.relationships, &previous.relationships, &mut ids);
    keep_notes(&mut mapped, previous, &mut ids);
    keep_schemas(&mut mapped, previous, &enum_places, &table_places);
    mapped
}

/// A table that was read alone, with the ids of `known`, the table it was before, and ids from
/// `new_id` for what is new in it. Its types name enums by the ids in `enum_ids`.
pub(super) fn keep_known_table(
    mut table: Table,
    known: &Table,
    enum_ids: HashMap<Id, Id>,
    new_id: &mut dyn FnMut() -> Id,
) -> Table {
    let mut ids = FinalIds {
        by_mapped_id: enum_ids,
        new_id,
    };
    keep_table(&mut table, Some(known), &mut ids);
    table.schema_id.clone_from(&known.schema_id);
    table.group_id.clone_from(&known.group_id);
    table
}

/// Gives a table and all it holds their ids. `known` is the table it was before.
fn keep_table(table: &mut Table, known: Option<&Table>, ids: &mut FinalIds) {
    ids.give(&mut table.id, known.map(|known| &known.id));
    let references = [&mut table.schema_id, &mut table.group_id];
    references
        .into_iter()
        .flatten()
        .for_each(|id| ids.follow(id));
    let known_columns = known.map_or(&[][..], |known| &known.columns);
    let column_places = pair_by_name(
        &names_alone(table.columns.iter().map(|column| &*column.name)),
        &names_alone(known_columns.iter().map(|column| &*column.name)),
        true,
    );
    for (column, place) in table.columns.iter_mut().zip(&column_places) {
        let known_column = at_place(known_columns, *place);
        ids.give(&mut column.id, known_column.map(|known| &known.id));
        if let ColumnType::NamedEnum { enum_id, .. } = &mut column.column_type {
            ids.follow(enum_id);
        }
        if let Some(known_column) = known_column {
            keep_identity(column, known_column);
        }
    }
    if let Some(records) = &mut table.records {
        for column_id in &mut records.columns {
            ids.follow(column_id);
        }
    }
    keep_indexes(table, known, ids);
    keep_checks(table, known, &column_places, ids);
}

/// Indexes are the same by their name, else by their kind and parts.
fn keep_indexes(table: &mut Table, known: Option<&Table>, ids: &mut FinalIds) {
    if table.indexes.is_empty() {
        return;
    }
    for part in table.indexes.iter_mut().flat_map(|index| &mut index.parts) {
        if let IndexPart::Column { column_id, .. } = part {
            ids.follow(column_id);
        }
    }
    let known_indexes = known.map_or(&[][..], |known| &known.indexes);
    let mut pairing = Pairing::new(table.indexes.len(), known_indexes.len());
    pairing.pair_equal(
        table.indexes.iter().map(|index| present(&index.name)),
        known_indexes.iter().map(|index| present(&index.name)),
    );
    pairing.pair_equal(
        table.indexes.iter().map(|index| Some(index_shape(index))),
        known_indexes.iter().map(|index| Some(index_shape(index))),
    );
    for (index, place) in table.indexes.iter_mut().zip(pairing.into_places()) {
        let known_index = at_place(known_indexes, place);
        ids.give(&mut index.id, known_index.map(|known| &known.id));
        if let Some(known_index) = known_index {
            keep_part_lengths(index, known_index);
        }
    }
}

/// Checks are the same by their name, else by their expression, on a column or not.
fn keep_checks(
    table: &mut Table,
    known: Option<&Table>,
    column_places: &[Option<usize>],
    ids: &mut FinalIds,
) {
    let has_checks = table.columns.iter().any(|column| !column.checks.is_empty());
    if !has_checks && table.checks.is_empty() {
        return;
    }
    let known_checks = known.map_or_else(Vec::new, |known| {
        checks_in_order(&known.columns, &known.checks)
    });
    let checks = checks_in_order(&table.columns, &table.checks);
    let mut pairing = Pairing::new(checks.len(), known_checks.len());
    pairing.pair_equal(
        checks.iter().map(|found| present(&found.check.name)),
        known_checks.iter().map(|known| present(&known.check.name)),
    );
    pairing.pair_equal(
        checks
            .iter()
            .map(|found| Some(expression_text(found.check))),
        known_checks
            .iter()
            .map(|known| Some(expression_text(known.check))),
    );
    let places = pairing.into_places();
    let column_checks = table
        .columns
        .iter_mut()
        .flat_map(|column| &mut column.checks);
    for (check, place) in column_checks.chain(&mut table.checks).zip(&places) {
        let known_check = at_place(&known_checks, *place);
        ids.give(&mut check.id, known_check.map(|known| &known.check.id));
    }
    // The checks of the table itself come after those of its columns.
    let column_check_count = places.len().saturating_sub(table.checks.len());
    let own_places = places.get(column_check_count..).unwrap_or_default();
    return_checks_to_columns(table, own_places, &known_checks, column_places);
}

/// Relationships are the same by a name that no other one has, else by the columns they link, from
/// whichever side.
fn keep_relationship_ids(
    relationships: &mut [Relationship],
    known: &[Relationship],
    ids: &mut FinalIds,
) {
    for relationship in &mut *relationships {
        for end in [&mut relationship.from, &mut relationship.to] {
            ids.follow(&mut end.table_id);
            for column_id in &mut end.column_ids {
                ids.follow(column_id);
            }
        }
    }
    let mut pairing = Pairing::new(relationships.len(), known.len());
    pairing.pair_equal(names_of_one(relationships), names_of_one(known));
    pairing.pair_equal(
        relationships
            .iter()
            .map(|found| Some(linked_columns(found))),
        known.iter().map(|known| Some(linked_columns(known))),
    );
    for (relationship, place) in relationships.iter_mut().zip(pairing.into_places()) {
        ids.give(
            &mut relationship.id,
            at_place(known, place).map(|known| &known.id),
        );
    }
}

/// Sticky notes are the same by their name, which is the writer's for one without.
fn keep_notes(mapped: &mut SchemaSection, previous: &SchemaSection, ids: &mut FinalIds) {
    let written_names = |schema: &SchemaSection| -> Vec<String> {
        let notes = schema.notes.iter().enumerate();
        notes
            .map(|(place, note)| {
                present(&note.name).map_or_else(|| generated_note_name(place), str::to_owned)
            })
            .collect()
    };
    let (names, known_names) = (written_names(mapped), written_names(previous));
    let places = pair_by_name(
        &names_alone(names.iter().map(String::as_str)),
        &names_alone(known_names.iter().map(String::as_str)),
        true,
    );
    let group_ids: HashSet<&Id> = mapped.groups.iter().map(|group| &group.id).collect();
    for (place, (note, known_place)) in mapped.notes.iter_mut().zip(places).enumerate() {
        let known_note = at_place(&previous.notes, known_place);
        ids.give(&mut note.id, known_note.map(|known| &known.id));
        if let Some(known_note) = known_note {
            keep_note_details(note, place, known_note, &group_ids);
        }
    }
}
