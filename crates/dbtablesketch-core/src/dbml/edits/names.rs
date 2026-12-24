//! What the names in a text mean after a change. A place that names a table, a column or an enum
//! follows its new name in the form it is written in: an alias stays an alias, and a name without
//! its schema stays without one while it still means the same object.

use std::collections::HashMap;

use rowan::TextRange;

use super::super::dbml_text::dbml_name;
use super::super::mapping::{DEFAULT_SCHEMA_NAME, QualifiedName, TableLookup};
use super::super::syntax_view::{WrittenName, range_of_names};
use super::text_changes::{TextChanges, bytes};
use crate::model::{Enum, Id, Schema, SchemaSection, Table};

/// The names of the tables, columns and enums of one schema.
pub(in crate::dbml) struct Names<'schema> {
    pub(super) schema: &'schema SchemaSection,
    schema_names: HashMap<&'schema str, &'schema str>,
    table_places: HashMap<&'schema str, usize>,
    table_lookup: TableLookup,
    enum_ids: HashMap<QualifiedName, &'schema str>,
    /// The enum of each name, whatever its schema; `None` when several schemas have one.
    only_enum_ids: HashMap<&'schema str, Option<&'schema str>>,
    enums: HashMap<&'schema str, &'schema Enum>,
}

/// The names of the schemas a text says, by id: `public` is the diagram's own.
fn said_schema_names(schemas: &[Schema]) -> HashMap<&str, &str> {
    schemas
        .iter()
        .filter(|namespace| !namespace.name.is_empty() && namespace.name != DEFAULT_SCHEMA_NAME)
        .map(|namespace| (namespace.id.as_str(), namespace.name.as_str()))
        .collect()
}

impl<'schema> Names<'schema> {
    pub(in crate::dbml) fn new(schema: &'schema SchemaSection) -> Self {
        let schema_names = said_schema_names(&schema.schemas);
        let qualified = |schema_id: &Option<Id>, name: &str| QualifiedName {
            schema_name: schema_id
                .as_deref()
                .and_then(|id| schema_names.get(id))
                .map(|name| (*name).to_owned()),
            name: name.to_owned(),
        };
        let mut table_lookup = TableLookup::default();
        let mut table_places = HashMap::with_capacity(schema.tables.len());
        for (place, table) in schema.tables.iter().enumerate() {
            let alias = table.alias.as_deref().filter(|alias| !alias.is_empty());
            table_lookup.add(&qualified(&table.schema_id, &table.name), alias, place);
            table_places.insert(table.id.as_str(), place);
        }
        let mut enum_ids = HashMap::new();
        let mut only_enum_ids = HashMap::new();
        let mut enums = HashMap::new();
        for named_enum in &schema.enums {
            let id = named_enum.id.as_str();
            enums.insert(id, named_enum);
            enum_ids
                .entry(qualified(&named_enum.schema_id, &named_enum.name))
                .or_insert(id);
            only_enum_ids
                .entry(named_enum.name.as_str())
                .and_modify(|only_id| *only_id = None)
                .or_insert(Some(id));
        }
        Self {
            schema,
            schema_names,
            table_places,
            table_lookup,
            enum_ids,
            only_enum_ids,
            enums,
        }
    }

    pub(super) fn table(&self, table_id: &str) -> Option<&'schema Table> {
        self.schema.tables.get(*self.table_places.get(table_id)?)
    }

    /// The table that the parts of a name mean.
    pub(super) fn named_table(&self, parts: &[WrittenName]) -> Option<&'schema Table> {
        self.table_of(parts.iter().map(|part| part.text.clone()).collect())
    }

    pub(in crate::dbml) fn table_of(&self, parts: Vec<String>) -> Option<&'schema Table> {
        self.schema.tables.get(self.table_lookup.find(parts)?)
    }

    /// The name of a schema as a text says it, `None` for the diagram's own.
    pub(in crate::dbml) fn schema_name(&self, schema_id: Option<&Id>) -> Option<&'schema str> {
        self.schema_names.get(schema_id?.as_str()).copied()
    }

    /// The enum that a column type of `table` means by these parts.
    fn enum_id_of(&self, parts: &[String], table: &Table) -> Option<&'schema str> {
        let written_name = QualifiedName::from_parts(parts.to_vec())?;
        if parts.len() > 1 {
            return self.enum_ids.get(&written_name).copied();
        }
        let name_in_table_schema = QualifiedName {
            schema_name: self
                .schema_name(table.schema_id.as_ref())
                .map(str::to_owned),
            name: written_name.name.clone(),
        };
        self.enum_ids
            .get(&name_in_table_schema)
            .or_else(|| self.enum_ids.get(&written_name))
            .copied()
            .or_else(|| *self.only_enum_ids.get(written_name.name.as_str())?)
    }

    /// Whether these parts mean the enum `enum_id` in a column of `table`.
    pub(super) fn is_enum(&self, parts: &[WrittenName], table: &Table, enum_id: &str) -> bool {
        let texts: Vec<String> = parts.iter().map(|part| part.text.clone()).collect();
        self.enum_id_of(&texts, table) == Some(enum_id)
    }

    /// Whether each name that a text can use for another place means the same in both schemas.
    pub(super) fn are_as_in(&self, before: &Names) -> bool {
        let has_same_enums = self.enums.len() == before.enums.len()
            && self.enum_ids.len() == before.enum_ids.len()
            && self
                .enum_ids
                .iter()
                .all(|(name, id)| before.enum_ids.get(name) == Some(id));
        has_same_enums
            && self.schema.tables.len() == before.schema.tables.len()
            && self.schema.tables.iter().all(|table| {
                before.table(&table.id).is_some_and(|known| {
                    known.name == table.name
                        && known.alias == table.alias
                        && self.schema_name(table.schema_id.as_ref())
                            == before.schema_name(known.schema_id.as_ref())
                        && known.columns.len() == table.columns.len()
                        && known
                            .columns
                            .iter()
                            .zip(&table.columns)
                            .all(|(known, column)| {
                                known.id == column.id && known.name == column.name
                            })
                })
            })
    }
}

/// The parts of the names an object can be called by, the ones like `written` first.
fn candidates(written: &[String], schema_name: Option<&str>, name: &str) -> Vec<Vec<String>> {
    let with = |schema_name: &str| vec![schema_name.to_owned(), name.to_owned()];
    let mut names = Vec::new();
    if let [.., written_schema, _] = written {
        // `public.users` keeps its schema while the table has none of its own.
        names.push(with(written_schema));
    } else {
        names.push(vec![name.to_owned()]);
    }
    names.push(schema_name.map_or_else(|| vec![name.to_owned()], with));
    names.push(with(schema_name.unwrap_or(DEFAULT_SCHEMA_NAME)));
    names
}

/// Puts a name in the place of another one, only the parts that differ when both have as many.
pub(super) fn replace_name(changes: &mut TextChanges, written: &[WrittenName], name: &[String]) {
    if written.len() == name.len() {
        for (part, new_text) in written.iter().zip(name) {
            if part.text != *new_text {
                changes.replace(bytes(part.range), dbml_name(new_text));
            }
        }
    } else if let Some(range) = range_of_names(written) {
        let parts: Vec<String> = name.iter().map(|part| dbml_name(part)).collect();
        changes.replace(bytes(range), parts.join("."));
    }
}

/// Lets the name of a table follow what it means now. One whose table is gone stays: what it is in
/// goes too.
pub(super) fn follow_table(
    changes: &mut TextChanges,
    written: &[WrittenName],
    before: &Names,
    after: &Names,
) {
    let Some(table) = before.named_table(written) else {
        return;
    };
    let is_meant = |found: Option<&Table>| found.is_some_and(|found| found.id == table.id);
    let Some(new_table) = after.table(&table.id) else {
        return;
    };
    if is_meant(after.named_table(written)) {
        return;
    }
    let texts: Vec<String> = written.iter().map(|part| part.text.clone()).collect();
    let mut names = Vec::new();
    let is_alias =
        texts.len() == 1 && table.alias.as_ref() == texts.first() && table.name != texts[0];
    if is_alias && let Some(alias) = new_table.alias.clone().filter(|alias| !alias.is_empty()) {
        names.push(vec![alias]);
    }
    let schema_name = after.schema_name(new_table.schema_id.as_ref());
    names.extend(candidates(&texts, schema_name, &new_table.name));
    let fitting = names
        .iter()
        .find(|name| is_meant(after.table_of((*name).clone())));
    if let Some(name) = fitting.or(names.last()) {
        replace_name(changes, written, name);
    }
}

/// Lets a column's name follow; one whose column is gone stays.
pub(super) fn follow_column(
    changes: &mut TextChanges,
    written: &WrittenName,
    before: &Table,
    after: &Table,
) {
    let column = before
        .columns
        .iter()
        .find(|column| column.name == written.text);
    let new_column =
        column.and_then(|column| after.columns.iter().find(|found| found.id == column.id));
    if let Some(new_column) = new_column
        && new_column.name != written.text
    {
        changes.replace(bytes(written.range), dbml_name(&new_column.name));
    }
}

/// Lets the name of an enum follow in the type of `column`. `written_type` is the type as the
/// writer has it now, for a quoted one that holds more than the name (`"mood[]"`).
pub(super) fn follow_enum(
    changes: &mut TextChanges,
    written: &[WrittenName],
    enum_id: &str,
    (before, table_before): (&Names, &Table),
    (after, table): (&Names, &Table),
    (type_range, written_type): (TextRange, String),
) {
    let is_name_alone = before.is_enum(written, table_before, enum_id);
    if is_name_alone && after.is_enum(written, table, enum_id) {
        return;
    }
    let texts: Vec<String> = written.iter().map(|part| part.text.clone()).collect();
    let Some(named_enum) = after.enums.get(enum_id) else {
        return;
    };
    let schema_name = after.schema_name(named_enum.schema_id.as_ref());
    let names = candidates(&texts, schema_name, &named_enum.name);
    let fitting = names
        .iter()
        .find(|name| after.enum_id_of(name, table) == Some(enum_id));
    match fitting {
        Some(name) if is_name_alone => replace_name(changes, written, name),
        _ => changes.replace(bytes(type_range), written_type),
    }
}
