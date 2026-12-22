//! Which object of a text is which one of the diagram: lists compared by name, by what their
//! objects say and by place.

use std::collections::{HashMap, HashSet, VecDeque};
use std::hash::Hash;

use super::super::dbml_text::dbml_expression;
use super::super::mapping::DEFAULT_SCHEMA_NAME;
use crate::model::{Check, Column, Enum, Id, Index, IndexKind, IndexPart, Relationship, Schema};
use crate::model::{SortOrder, Table};

/// A name with that of its schema, `None` for the diagram's own schema and for what has none.
pub(super) type NameInSchema<'schema> = (Option<&'schema str>, &'schema str);

/// The text of an optional name, `None` when it is empty as the writer leaves it out then.
pub(super) fn present(name: &Option<String>) -> Option<&str> {
    name.as_deref().filter(|name| !name.is_empty())
}

/// Names of things that belong to no schema.
pub(super) fn names_alone<'schema>(
    names: impl Iterator<Item = &'schema str>,
) -> Vec<NameInSchema<'schema>> {
    names.map(|name| (None, name)).collect()
}

/// Something that can stand in a schema.
pub(super) trait InSchema {
    /// The id of its schema.
    fn schema_id(&self) -> Option<&Id>;
    /// Its own name.
    fn name(&self) -> &str;
}

impl InSchema for Table {
    fn schema_id(&self) -> Option<&Id> {
        self.schema_id.as_ref()
    }
    fn name(&self) -> &str {
        &self.name
    }
}

impl InSchema for Enum {
    fn schema_id(&self) -> Option<&Id> {
        self.schema_id.as_ref()
    }
    fn name(&self) -> &str {
        &self.name
    }
}

/// Whether a text cannot tell a schema of this name from the diagram's own.
pub(super) fn is_own_schema(schema_name: &str) -> bool {
    schema_name.is_empty() || schema_name == DEFAULT_SCHEMA_NAME
}

/// The names of tables or enums with their schemas.
pub(super) fn qualified_names<'schema, Object: InSchema>(
    schemas: &'schema [Schema],
    objects: &'schema [Object],
) -> Vec<NameInSchema<'schema>> {
    let schema_names: HashMap<&Id, &str> = schemas
        .iter()
        .filter(|namespace| !is_own_schema(&namespace.name))
        .map(|namespace| (&namespace.id, namespace.name.as_str()))
        .collect();
    objects
        .iter()
        .map(|object| {
            let schema_name = object.schema_id().and_then(|id| schema_names.get(id));
            (schema_name.copied(), object.name())
        })
        .collect()
}

/// Pairs the objects of a text with those the diagram has, each at most once.
pub(super) struct Pairing {
    /// For each object of the text the place of the diagram's one.
    places: Vec<Option<usize>>,
    is_taken: Vec<bool>,
}

impl Pairing {
    pub(super) fn new(count: usize, known_count: usize) -> Self {
        Self {
            places: vec![None; count],
            is_taken: vec![false; known_count],
        }
    }

    /// Pairs those left on both sides whose keys are equal, the first ones first. One without a
    /// key stays as it is.
    pub(super) fn pair_equal<Key: Eq + Hash>(
        &mut self,
        keys: impl Iterator<Item = Option<Key>>,
        known_keys: impl Iterator<Item = Option<Key>>,
    ) {
        let mut free_places: HashMap<Key, VecDeque<usize>> = HashMap::new();
        for (known_place, (key, is_taken)) in known_keys.zip(&self.is_taken).enumerate() {
            if let Some(key) = key
                && !is_taken
            {
                free_places.entry(key).or_default().push_back(known_place);
            }
        }
        for (place, key) in self.places.iter_mut().zip(keys) {
            if place.is_some() {
                continue;
            }
            *place = key.and_then(|key| free_places.get_mut(&key)?.pop_front());
            if let Some(is_taken) = place.and_then(|place| self.is_taken.get_mut(place)) {
                *is_taken = true;
            }
        }
    }

    pub(super) fn into_places(self) -> Vec<Option<usize>> {
        self.places
    }
}

/// Pairs two lists by name. With `finds_renamed`, lists that differ in one name only are the same
/// ones in the same order, and that one was renamed. It is a rename only within its schema.
pub(super) fn pair_by_name(
    names: &[NameInSchema],
    known_names: &[NameInSchema],
    finds_renamed: bool,
) -> Vec<Option<usize>> {
    if finds_renamed && names.len() == known_names.len() {
        let mut changed = names
            .iter()
            .zip(known_names)
            .filter(|(name, known_name)| name != known_name);
        let has_one_renamed = match (changed.next(), changed.next()) {
            (None, _) => true,
            (Some((name, known_name)), None) => name.0 == known_name.0,
            _ => false,
        };
        if has_one_renamed {
            return (0..names.len()).map(Some).collect();
        }
    }
    let mut pairing = Pairing::new(names.len(), known_names.len());
    pairing.pair_equal(
        names.iter().map(|name| Some(*name)),
        known_names.iter().map(|name| Some(*name)),
    );
    pairing.into_places()
}

/// The names of relationships that no other one of the list has.
pub(super) fn names_of_one(relationships: &[Relationship]) -> impl Iterator<Item = Option<&str>> {
    let mut seen: HashSet<&str> = HashSet::new();
    let shared: HashSet<&str> = relationships
        .iter()
        .filter_map(|relationship| present(&relationship.name))
        .filter(|name| !seen.insert(name))
        .collect();
    relationships
        .iter()
        .map(move |relationship| present(&relationship.name).filter(|name| !shared.contains(name)))
}

/// A part of an index as its text says it: the column's id or the expression, and the order.
#[derive(PartialEq, Eq, Hash)]
pub(super) enum PartShape<'index> {
    Column(&'index Id, bool),
    Expression(String, bool),
}

/// What an index without a name is known by.
pub(super) fn index_shape(index: &Index) -> (u8, Vec<PartShape<'_>>) {
    let kind = match index.kind {
        IndexKind::Index => 0,
        IndexKind::Unique => 1,
        IndexKind::Primary => 2,
    };
    let parts = index.parts.iter().map(|part| match part {
        IndexPart::Column {
            column_id, order, ..
        } => PartShape::Column(column_id, *order == SortOrder::Desc),
        IndexPart::Expression { expression, order } => {
            PartShape::Expression(dbml_expression(expression), *order == SortOrder::Desc)
        }
    });
    (kind, parts.collect())
}

/// A check with the place of the column it stands on, and its place among that column's checks.
pub(super) struct KnownCheck<'table> {
    pub(super) check: &'table Check,
    pub(super) on_column: Option<(usize, usize)>,
}

/// The checks of the columns, then those of the table itself.
pub(super) fn checks_in_order<'table>(
    columns: &'table [Column],
    table_checks: &'table [Check],
) -> Vec<KnownCheck<'table>> {
    let on_columns = columns
        .iter()
        .enumerate()
        .flat_map(|(column_place, column)| {
            let checks = column.checks.iter().enumerate();
            checks.map(move |(place, check)| KnownCheck {
                check,
                on_column: Some((column_place, place)),
            })
        });
    let on_table = table_checks.iter().map(|check| KnownCheck {
        check,
        on_column: None,
    });
    on_columns.chain(on_table).collect()
}

/// A check's expression as the writer writes it, since that can add a space.
pub(super) fn expression_text(check: &Check) -> String {
    dbml_expression(&check.expression)
}
