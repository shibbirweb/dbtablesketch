//! A change of the document's schema, object by object: what reading a DBML text gives the core
//! in place of the whole schema (a schema of 2,000 tables is megabytes of JSON), and what an undo
//! step of code mode keeps.
//!
//! `core.wasm` holds this for each kind of object, so it is written to stay small: the changed
//! objects are a [`SchemaSection`], which the module reads and writes already, and nothing sorts.

use std::collections::{HashMap, HashSet};
use std::hash::{DefaultHasher, Hash, Hasher};

use serde::{Deserialize, Serialize};

use crate::model::{Enum, Group, Id, Note, Relationship, Schema, SchemaSection, Table};

/// An object of the schema that stands in a list and has an id.
trait ListedObject {
    fn id(&self) -> &Id;
}

macro_rules! listed_objects {
    ($($object:ty),+) => {
        $(impl ListedObject for $object {
            fn id(&self) -> &Id {
                &self.id
            }
        })+
    };
}

listed_objects!(Schema, Enum, Table, Relationship, Group, Note);

/// A number for the order of each kind of object, to see that it changed without keeping it.
pub(super) type OrderHashes = [u64; 6];

fn hash_of_order<Object: ListedObject>(objects: &[Object]) -> u64 {
    let mut hasher = DefaultHasher::new();
    for object in objects {
        object.id().hash(&mut hasher);
    }
    hasher.finish()
}

/// The orders of the objects of `schema`.
pub(super) fn order_hashes(schema: &SchemaSection) -> OrderHashes {
    [
        hash_of_order(&schema.schemas),
        hash_of_order(&schema.enums),
        hash_of_order(&schema.tables),
        hash_of_order(&schema.relationships),
        hash_of_order(&schema.groups),
        hash_of_order(&schema.notes),
    ]
}

/// Adds the touched ones of `objects` to `set` and gives their order when `has_other_order`.
fn take_touched<Object: ListedObject + Clone>(
    objects: &[Object],
    is_touched: impl Fn(&Object) -> bool,
    set: &mut Vec<Object>,
    has_other_order: bool,
) -> NewOrder {
    set.extend(objects.iter().filter(|one| is_touched(one)).cloned());
    has_other_order.then(|| objects.iter().map(|one| one.id().clone()).collect())
}

/// Every id of a list in its new order, when objects came, went or moved.
type NewOrder = Option<Vec<Id>>;

/// A change of the schema.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SchemaChange {
    /// Objects that are new or not as they were; tables with all their parts.
    pub set: SchemaSection,
    /// Objects of any kind that are gone.
    pub removed: Vec<Id>,
    /// The order of the schemas, enums, tables, relationships, groups and notes.
    orders: [NewOrder; 6],
}

impl Default for SchemaChange {
    fn default() -> Self {
        Self {
            set: SchemaSection {
                schemas: Vec::new(),
                enums: Vec::new(),
                tables: Vec::new(),
                relationships: Vec::new(),
                groups: Vec::new(),
                notes: Vec::new(),
            },
            removed: Vec::new(),
            orders: Default::default(),
        }
    }
}

/// Adds the change that makes `before` into `after` to `set` and `removed` and gives the order.
#[cfg(feature = "dbml-import")]
fn compare_lists<Object: ListedObject + Clone + PartialEq>(
    before: &[Object],
    after: &[Object],
    set: &mut Vec<Object>,
    removed: &mut Vec<Id>,
) -> NewOrder {
    let is_same_order = before.len() == after.len()
        && before
            .iter()
            .zip(after)
            .all(|(before, after)| before.id() == after.id());
    if is_same_order {
        let changed = before.iter().zip(after).filter(|(old, new)| old != new);
        set.extend(changed.map(|(_, new)| new.clone()));
        return None;
    }
    let known: HashMap<&Id, &Object> = before.iter().map(|old| (old.id(), old)).collect();
    let kept: HashSet<&Id> = after.iter().map(ListedObject::id).collect();
    let changed = after.iter().filter(|new| known.get(new.id()) != Some(new));
    set.extend(changed.cloned());
    let gone = before.iter().map(ListedObject::id);
    removed.extend(gone.filter(|id| !kept.contains(id)).cloned());
    Some(after.iter().map(|new| new.id().clone()).collect())
}

/// Changes `objects`: puts `set` in, takes the ids in `removed` out and orders the rest. `set` and
/// `order` become what takes the change back, and what `set` added goes to `added`. An object
/// `order` does not name stays, behind the others.
fn change_list<Object: ListedObject>(
    objects: &mut Vec<Object>,
    set: &mut Vec<Object>,
    removed: &HashSet<Id>,
    order: &mut NewOrder,
    added: &mut Vec<Id>,
) {
    if set.is_empty() && removed.is_empty() && order.is_none() {
        return;
    }
    let order_before = objects.iter().map(|object| object.id().clone()).collect();
    let mut places: HashMap<Id, usize> = HashMap::with_capacity(objects.len() + set.len());
    // The old order stands when there is no new one.
    for id in order.as_ref().unwrap_or(&order_before) {
        places.insert(id.clone(), places.len());
    }
    for id in objects.iter().chain(&*set).map(ListedObject::id) {
        if !places.contains_key(id) {
            places.insert(id.clone(), places.len());
        }
    }
    let mut slots: Vec<Option<Object>> = Vec::new();
    slots.resize_with(places.len(), || None);
    let new_ids = std::mem::take(set).into_iter().map(|object| {
        let id = object.id().clone();
        slots[places[&id]] = Some(object);
        id
    });
    let mut new_ids: HashSet<Id> = new_ids.collect();
    for object in objects.drain(..) {
        new_ids.remove(object.id());
        let slot = &mut slots[places[object.id()]];
        if slot.is_some() || removed.contains(object.id()) {
            set.push(object);
        } else {
            *slot = Some(object);
        }
    }
    added.extend(new_ids);
    objects.extend(slots.into_iter().flatten());
    if order.is_some() {
        *order = Some(order_before);
    }
}

impl SchemaChange {
    /// Whether the schema stays as it is.
    pub fn is_empty(&self) -> bool {
        self.removed.is_empty()
            && self.set_ids().is_empty()
            && self.orders == Self::default().orders
    }

    /// Whether anything but sticky notes changes. A change of notes alone does not count as one of
    /// the schema, as in the operations on notes.
    pub fn is_more_than_notes(&self) -> bool {
        self.set_ids().len() > self.set.notes.len() || self.orders[..5].iter().any(Option::is_some)
    }

    /// The change that made `schema`, told by the ids it touched and the orders before it. An id
    /// that names no object there is gone, or is a part of a table, which changes nothing.
    pub(super) fn of_touched(
        schema: &SchemaSection,
        touched: &[Id],
        orders_before: &OrderHashes,
    ) -> Self {
        let mut change = Self::default();
        let ids: HashSet<&Id> = touched.iter().collect();
        let orders = order_hashes(schema);
        let is_other = |kind: usize| orders[kind] != orders_before[kind];
        let has_touched_part = |table: &Table| {
            ids.contains(&table.id)
                || table.columns.iter().any(|column| ids.contains(&column.id))
                || table.indexes.iter().any(|index| ids.contains(&index.id))
        };
        let set = &mut change.set;
        change.orders = [
            take_touched(
                &schema.schemas,
                |one| ids.contains(&one.id),
                &mut set.schemas,
                is_other(0),
            ),
            take_touched(
                &schema.enums,
                |one| ids.contains(&one.id),
                &mut set.enums,
                is_other(1),
            ),
            take_touched(
                &schema.tables,
                has_touched_part,
                &mut set.tables,
                is_other(2),
            ),
            take_touched(
                &schema.relationships,
                |one| ids.contains(&one.id),
                &mut set.relationships,
                is_other(3),
            ),
            take_touched(
                &schema.groups,
                |one| ids.contains(&one.id),
                &mut set.groups,
                is_other(4),
            ),
            take_touched(
                &schema.notes,
                |one| ids.contains(&one.id),
                &mut set.notes,
                is_other(5),
            ),
        ];
        let set_ids: HashSet<Id> = change.set_ids().into_iter().cloned().collect();
        let gone = touched.iter().filter(|id| !set_ids.contains(*id));
        change.removed = gone.cloned().collect();
        change
    }

    /// The same change with every object left in its place.
    pub fn without_order(mut self) -> Self {
        self.orders = Self::default().orders;
        self
    }

    /// The ids of what is new or changed.
    pub fn set_ids(&self) -> Vec<&Id> {
        let set = &self.set;
        let mut ids: Vec<&Id> = Vec::new();
        ids.extend(set.schemas.iter().map(|object| &object.id));
        ids.extend(set.enums.iter().map(|object| &object.id));
        ids.extend(set.tables.iter().map(|object| &object.id));
        ids.extend(set.relationships.iter().map(|object| &object.id));
        ids.extend(set.groups.iter().map(|object| &object.id));
        ids.extend(set.notes.iter().map(|object| &object.id));
        ids
    }

    /// The change that puts `table` in the place of the one with its id.
    #[cfg(feature = "dbml-import")]
    pub fn of_table(table: Table) -> Self {
        let mut change = Self::default();
        change.set.tables.push(table);
        change
    }

    /// The change that makes `before` into `after`.
    #[cfg(feature = "dbml-import")]
    pub fn between(before: &SchemaSection, after: &SchemaSection) -> Self {
        let mut change = Self::default();
        let (set, removed) = (&mut change.set, &mut change.removed);
        change.orders = [
            compare_lists(&before.schemas, &after.schemas, &mut set.schemas, removed),
            compare_lists(&before.enums, &after.enums, &mut set.enums, removed),
            compare_lists(&before.tables, &after.tables, &mut set.tables, removed),
            compare_lists(
                &before.relationships,
                &after.relationships,
                &mut set.relationships,
                removed,
            ),
            compare_lists(&before.groups, &after.groups, &mut set.groups, removed),
            compare_lists(&before.notes, &after.notes, &mut set.notes, removed),
        ];
        change
    }

    /// Changes `schema` and gives the change that takes it back.
    pub fn apply(mut self, schema: &mut SchemaSection) -> Self {
        let removed: HashSet<Id> = self.removed.into_iter().collect();
        let mut added = Vec::new();
        let set = &mut self.set;
        let [schemas, enums, tables, relationships, groups, notes] = &mut self.orders;
        change_list(
            &mut schema.schemas,
            &mut set.schemas,
            &removed,
            schemas,
            &mut added,
        );
        change_list(
            &mut schema.enums,
            &mut set.enums,
            &removed,
            enums,
            &mut added,
        );
        change_list(
            &mut schema.tables,
            &mut set.tables,
            &removed,
            tables,
            &mut added,
        );
        change_list(
            &mut schema.relationships,
            &mut set.relationships,
            &removed,
            relationships,
            &mut added,
        );
        change_list(
            &mut schema.groups,
            &mut set.groups,
            &removed,
            groups,
            &mut added,
        );
        change_list(
            &mut schema.notes,
            &mut set.notes,
            &removed,
            notes,
            &mut added,
        );
        self.removed = added;
        self
    }
}

#[cfg(all(test, feature = "dbml-import"))]
mod tests {
    use super::*;

    /// A schema with these database schemas, and as many notes with ids of their own.
    fn schema(names: &[(&str, &str)]) -> SchemaSection {
        let schemas = names.iter().map(|(id, name)| Schema {
            id: id.to_string(),
            name: name.to_string(),
            comment: String::new(),
        });
        let groups = names.iter().map(|(id, name)| Group {
            id: format!("group-{id}"),
            name: name.to_string(),
            color: None,
            comment: String::new(),
        });
        SchemaSection {
            schemas: schemas.collect(),
            groups: groups.collect(),
            ..SchemaChange::default().set
        }
    }

    #[test]
    fn a_change_between_two_schemas_makes_one_into_the_other_and_back() {
        let schemas = [
            schema(&[]),
            schema(&[("1", "a"), ("2", "b"), ("3", "c")]),
            schema(&[("1", "a"), ("2", "renamed"), ("3", "c")]),
            schema(&[("3", "c"), ("4", "new"), ("1", "a")]),
            schema(&[("5", "x"), ("1", "other")]),
        ];
        for before in &schemas {
            for after in &schemas {
                let change = SchemaChange::between(before, after);
                assert_eq!(change.is_empty(), before == after);
                let mut changed = before.clone();
                let taken_back = change.apply(&mut changed);
                assert_eq!(&changed, after);
                let again = taken_back.apply(&mut changed);
                assert_eq!(&changed, before);
                again.apply(&mut changed);
                assert_eq!(&changed, after);
            }
        }
    }

    #[test]
    fn an_object_the_change_does_not_know_stays() {
        let after = schema(&[("2", "b"), ("1", "a")]);
        let change = SchemaChange::between(&schema(&[("1", "a")]), &after);
        let mut changed = schema(&[("9", "unknown"), ("1", "a")]);
        change.apply(&mut changed);
        assert_eq!(changed, schema(&[("2", "b"), ("1", "a"), ("9", "unknown")]));
    }
}
