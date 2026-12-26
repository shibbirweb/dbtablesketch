//! What DBML cannot say about an object, taken from the one it was before (D32 of the dbml-parser
//! plan). `as_dbml_can_say` in the tests lists all of it.

use std::collections::{HashMap, HashSet, VecDeque};

use super::at_place;
use super::objects::{KnownCheck, is_own_schema, present};
use crate::model::{Check, Column, Id, Index, IndexPart, Note, Schema, SchemaSection, Table};

/// The name the writer gives a sticky note without one, by its place among the notes.
pub(super) fn generated_note_name(place: usize) -> String {
    format!("note_{}", place + 1)
}

/// DBML has only `increment` for a column that counts, so the seed and step stay while it does, and
/// so does a file's column with one of the two fields.
pub(super) fn keep_identity(column: &mut Column, known: &Column) {
    if column.auto_increment && (known.auto_increment || known.identity.is_some()) {
        column.identity.clone_from(&known.identity);
        column.auto_increment = known.auto_increment;
    }
}

/// A prefix length stays while the index has a part of the same column.
pub(super) fn keep_part_lengths(index: &mut Index, known: &Index) {
    let mut known_lengths: HashMap<&Id, VecDeque<Option<f64>>> = HashMap::new();
    for part in &known.parts {
        if let IndexPart::Column {
            column_id, length, ..
        } = part
        {
            known_lengths
                .entry(column_id)
                .or_default()
                .push_back(*length);
        }
    }
    for part in &mut index.parts {
        if let IndexPart::Column {
            column_id, length, ..
        } = part
        {
            let known_length = known_lengths
                .get_mut(column_id)
                .and_then(VecDeque::pop_front);
            *length = known_length.flatten();
        }
    }
}

/// A note's color, size and group. One without a name stays so while the text has the name that
/// the writer gives it at its place.
pub(super) fn keep_note_details(
    note: &mut Note,
    place: usize,
    known: &Note,
    group_ids: &HashSet<&Id>,
) {
    if present(&known.name).is_none() && note.name == Some(generated_note_name(place)) {
        note.name.clone_from(&known.name);
    }
    note.color.clone_from(&known.color);
    note.font_size = known.font_size;
    note.group_id = known.group_id.clone().filter(|id| group_ids.contains(id));
}

/// Puts the checks with a name back on their columns: the writer moves them to the table's own,
/// since a column's setting has no place for a name (D31). `known_places` are those of the
/// table's own checks among `known_checks`, `column_places` those of its columns.
pub(super) fn return_checks_to_columns(
    table: &mut Table,
    known_places: &[Option<usize>],
    known_checks: &[KnownCheck],
    column_places: &[Option<usize>],
) {
    let new_column_places: HashMap<usize, usize> = column_places
        .iter()
        .enumerate()
        .filter_map(|(place, known_place)| Some(((*known_place)?, place)))
        .collect();
    let mut returned: Vec<(usize, usize, Check)> = Vec::new();
    let mut table_checks: Vec<Check> = Vec::new();
    for (check, known_place) in std::mem::take(&mut table.checks)
        .into_iter()
        .zip(known_places)
    {
        let place_on_column = at_place(known_checks, *known_place)
            .filter(|known| present(&check.name).is_some() && check.name == known.check.name)
            .and_then(|known| {
                let (known_column, place) = known.on_column?;
                Some((*new_column_places.get(&known_column)?, place))
            });
        match place_on_column {
            Some((column_place, place)) => returned.push((column_place, place, check)),
            None => table_checks.push(check),
        }
    }
    table.checks = table_checks;
    returned.sort_by_key(|(column_place, place, _)| (*column_place, *place));
    for (column_place, place, check) in returned {
        if let Some(column) = table.columns.get_mut(column_place) {
            let place = place.min(column.checks.len());
            column.checks.insert(place, check);
        }
    }
}

/// The schemas in the order they had, with their comments, then the new ones. A schema that no
/// table or enum was in stays, since the text never had it; one that lost its last leaves with
/// it. `public` stays the schema of what was in it, though a text reads it as the diagram's own
/// (D15). The places are those of the enums and tables in `previous`.
pub(super) fn keep_schemas(
    mapped: &mut SchemaSection,
    previous: &SchemaSection,
    enum_places: &[Option<usize>],
    table_places: &[Option<usize>],
) {
    let own_schema_ids: HashSet<&Id> = previous
        .schemas
        .iter()
        .filter(|namespace| is_own_schema(&namespace.name))
        .map(|namespace| &namespace.id)
        .collect();
    let keep_own_schema = |schema_id: &mut Option<Id>, known_id: Option<&Id>| {
        if schema_id.is_none() {
            *schema_id = known_id.filter(|id| own_schema_ids.contains(id)).cloned();
        }
    };
    for (named_enum, place) in mapped.enums.iter_mut().zip(enum_places) {
        let known = at_place(&previous.enums, *place);
        let known_id = known.and_then(|known| known.schema_id.as_ref());
        keep_own_schema(&mut named_enum.schema_id, known_id);
    }
    for (table, place) in mapped.tables.iter_mut().zip(table_places) {
        let known = at_place(&previous.tables, *place);
        let known_id = known.and_then(|known| known.schema_id.as_ref());
        keep_own_schema(&mut table.schema_id, known_id);
    }
    let used_before = used_schema_ids(previous);
    let used_now = used_schema_ids(mapped);
    let mut schemas: Vec<Schema> = previous
        .schemas
        .iter()
        .filter(|namespace| {
            used_now.contains(&namespace.id) || !used_before.contains(&namespace.id)
        })
        .cloned()
        .collect();
    let kept_ids: HashSet<&Id> = previous.schemas.iter().map(|known| &known.id).collect();
    let new_schemas = mapped.schemas.iter();
    schemas.extend(
        new_schemas
            .filter(|namespace| !kept_ids.contains(&namespace.id))
            .cloned(),
    );
    mapped.schemas = schemas;
}

/// The ids of the schemas that a table or an enum is in.
fn used_schema_ids(schema: &SchemaSection) -> HashSet<&Id> {
    let of_enums = schema.enums.iter().map(|found| &found.schema_id);
    let of_tables = schema.tables.iter().map(|table| &table.schema_id);
    of_enums.chain(of_tables).flatten().collect()
}
