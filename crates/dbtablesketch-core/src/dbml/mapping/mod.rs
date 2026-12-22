//! From a parsed DBML text to the model's schema (`06-data-model.md`, Mapping to other formats).
//!
//! It works on broken text too: what cannot be read is left out, and what the file format
//! refuses (an empty name, a color with four digits) counts as such. Names can be used before
//! their block, so it goes over the text three times: the names of tables and enums, the tables'
//! columns, then what refers to columns.

mod tables;

use std::collections::HashMap;

use super::parser::ParsedText;
use super::syntax_view::{
    EnumSyntax, NameSyntax, NamedSyntax, SettingSyntax, SyntaxView, SyntaxWithSettings, TableSyntax,
};
use crate::model::{Dialect, Enum, EnumValue, Id, Schema, SchemaSection, Table};

/// DBML's default schema, which is the diagram's own in every dialect (D15 of the dbml-parser
/// plan).
const DEFAULT_SCHEMA_NAME: &str = "public";

/// What a text says, as the model holds it.
#[derive(Clone, Debug, PartialEq)]
#[allow(dead_code, reason = "code mode and DBML import will read it")]
pub struct MappedText {
    /// The database objects.
    pub schema: SchemaSection,
}

/// Maps a parsed text to the model, with types read as `dialect` has them.
#[allow(dead_code, reason = "code mode and DBML import will call it")]
pub fn map_to_schema(parsed: &ParsedText, dialect: Dialect) -> MappedText {
    let mut mapping = Mapping::new(dialect);
    let mut mapped_tables = Vec::new();
    for block in parsed.tree.children() {
        if let Some(table) = TableSyntax::cast(block.clone()) {
            mapped_tables.extend(mapping.add_table(table));
        } else if let Some(named_enum) = EnumSyntax::cast(block) {
            mapping.add_enum(&named_enum);
        }
    }
    for mapped_table in &mut mapped_tables {
        mapping.fill_table(mapped_table);
    }
    for mapped_table in &mut mapped_tables {
        mapping.add_indexes(mapped_table);
    }
    MappedText {
        schema: SchemaSection {
            schemas: mapping.schemas,
            enums: mapping.enums,
            tables: mapped_tables
                .into_iter()
                .map(|mapped_table| mapped_table.table)
                .collect(),
            relationships: Vec::new(),
            groups: Vec::new(),
            notes: Vec::new(),
        },
    }
}

/// A table while it is mapped, with the block it comes from.
struct MappedTable {
    syntax: TableSyntax,
    table: Table,
}

/// The name of a table or an enum with its schema, `None` for the diagram's own.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
struct QualifiedName {
    schema_name: Option<String>,
    name: String,
}

impl QualifiedName {
    /// The last two parts of a name; `None` when the name itself is empty.
    fn from_parts(mut parts: Vec<String>) -> Option<Self> {
        let name = parts.pop().filter(|name| !name.is_empty())?;
        let schema_name = parts.pop().filter(|schema_name| {
            !schema_name.is_empty() && schema_name.as_str() != DEFAULT_SCHEMA_NAME
        });
        Some(Self { schema_name, name })
    }
}

/// The text of a name of one part, when it is not empty.
fn single_name(name: Option<NameSyntax>) -> Option<String> {
    name?.single_part().filter(|name| !name.is_empty())
}

/// The last setting of this name.
fn last_setting<'settings>(
    settings: &'settings [SettingSyntax],
    name: &str,
) -> Option<&'settings SettingSyntax> {
    settings.iter().rfind(|setting| setting.name() == name)
}

/// The text the last setting of this name gives.
fn setting_text(settings: &[SettingSyntax], name: &str) -> Option<String> {
    last_setting(settings, name)?.value()?.text()
}

/// What the mapping has made so far, and its lookups by name.
struct Mapping {
    dialect: Dialect,
    /// How many ids it gave.
    id_count: usize,
    schemas: Vec<Schema>,
    schema_ids: HashMap<String, Id>,
    enums: Vec<Enum>,
    enum_ids: HashMap<QualifiedName, Id>,
    /// The enum of each name, whatever its schema; `None` when several schemas have one.
    only_enum_ids: HashMap<String, Option<Id>>,
}

impl Mapping {
    fn new(dialect: Dialect) -> Self {
        Self {
            dialect,
            id_count: 0,
            schemas: Vec::new(),
            schema_ids: HashMap::new(),
            enums: Vec::new(),
            enum_ids: HashMap::new(),
            only_enum_ids: HashMap::new(),
        }
    }

    fn next_id(&mut self) -> Id {
        self.id_count += 1;
        format!("dbml-{}", self.id_count)
    }

    /// The id of a schema, which is made when it is named for the first time.
    fn schema_id(&mut self, schema_name: Option<&str>) -> Option<Id> {
        let schema_name = schema_name?;
        if let Some(schema_id) = self.schema_ids.get(schema_name) {
            return Some(schema_id.clone());
        }
        let schema_id = self.next_id();
        self.schemas.push(Schema {
            id: schema_id.clone(),
            name: schema_name.to_owned(),
            comment: String::new(),
        });
        self.schema_ids
            .insert(schema_name.to_owned(), schema_id.clone());
        Some(schema_id)
    }

    fn add_enum(&mut self, syntax: &EnumSyntax) {
        let Some(qualified_name) = syntax
            .name()
            .and_then(|name| QualifiedName::from_parts(name.parts()))
        else {
            return;
        };
        let schema_id = self.schema_id(qualified_name.schema_name.as_deref());
        let enum_id = self.next_id();
        let values = syntax
            .values()
            .filter_map(|value| {
                Some(EnumValue {
                    name: single_name(value.name())?,
                    comment: setting_text(&value.settings(), "note").unwrap_or_default(),
                })
            })
            .collect();
        self.enums.push(Enum {
            id: enum_id.clone(),
            schema_id,
            name: qualified_name.name.clone(),
            values,
            comment: setting_text(&syntax.settings(), "note").unwrap_or_default(),
        });
        // Of two enums with the same name and schema, the first one is meant.
        if self.enum_ids.contains_key(&qualified_name) {
            return;
        }
        self.only_enum_ids
            .entry(qualified_name.name.clone())
            .and_modify(|only_enum_id| *only_enum_id = None)
            .or_insert_with(|| Some(enum_id.clone()));
        self.enum_ids.insert(qualified_name, enum_id);
    }

    /// The enum a column's type names: a dotted name says its schema; a bare one is looked up in
    /// the table's schema, in the diagram's own, then anywhere when only one has it.
    fn find_enum(&self, name_parts: &[String], table_schema_name: Option<&str>) -> Option<Id> {
        let written_name = QualifiedName::from_parts(name_parts.to_vec())?;
        if name_parts.len() > 1 {
            return self.enum_ids.get(&written_name).cloned();
        }
        let name_in_table_schema = QualifiedName {
            schema_name: table_schema_name.map(str::to_owned),
            name: written_name.name.clone(),
        };
        self.enum_ids
            .get(&name_in_table_schema)
            .or_else(|| self.enum_ids.get(&written_name))
            .or_else(|| self.only_enum_ids.get(&written_name.name)?.as_ref())
            .cloned()
    }
}
