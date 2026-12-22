//! From a parsed DBML text to the model's schema (`06-data-model.md`, Mapping to other formats).
//!
//! It works on broken text too: what cannot be read is left out, and what the file format
//! refuses (an empty name, a color with four digits) counts as such. Names can be used before
//! their block, so it goes over the text three times: the names of tables and enums, the tables'
//! columns, then what refers to tables and columns.

mod groups_and_notes;
mod records;
mod relationships;
mod table_lookup;
mod tables;

use std::collections::HashMap;

use super::parser::ParsedText;
use super::syntax_view::{
    EnumSyntax, NameSyntax, NamedSyntax, NoteSyntax, SettingSyntax, SyntaxView, SyntaxWithSettings,
    TableSyntax, blocks_at_the_top,
};
use crate::model::{Dialect, Enum, EnumValue, Id, Schema, SchemaSection, Table};
use relationships::ColumnRelationship;
use table_lookup::TableLookup;

/// DBML's default schema, which is the diagram's own in every dialect (D15 of the dbml-parser
/// plan).
const DEFAULT_SCHEMA_NAME: &str = "public";

/// What a text says, as the model holds it.
#[derive(Clone, Debug, PartialEq)]
#[allow(dead_code, reason = "code mode and DBML import will read it")]
pub struct MappedText {
    /// What the first `Project` block says.
    pub project: Option<ProjectDetails>,
    /// The database objects.
    pub schema: SchemaSection,
}

/// What a `Project` block says about the whole diagram, as written.
#[derive(Clone, Debug, PartialEq, Eq)]
#[allow(dead_code, reason = "code mode and DBML import will read it")]
pub struct ProjectDetails {
    /// The project's name.
    pub name: Option<String>,
    /// Its `Note`.
    pub note: Option<String>,
    /// Its `database_type`, which is only told, never applied (CM-03.8).
    pub database_type: Option<String>,
}

/// Maps a parsed text to the model, with types read as `dialect` has them.
#[allow(dead_code, reason = "code mode and DBML import will call it")]
pub fn map_to_schema(parsed: &ParsedText, dialect: Dialect) -> MappedText {
    let mut mapping = Mapping::new(dialect);
    let mut mapped_tables: Vec<MappedTable> = Vec::new();
    for block in parsed.tree.children() {
        if let Some(table) = TableSyntax::cast(block.clone()) {
            if let Some(mapped_table) = mapping.add_table(table) {
                mapping.table_lookup.add(
                    &mapped_table.qualified_name,
                    mapped_table.table.alias.as_deref(),
                    mapped_tables.len(),
                );
                mapped_tables.push(mapped_table);
            }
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
    let root = &parsed.tree;
    let relationships = mapping.read_relationships(&mapped_tables, blocks_at_the_top(root));
    let groups = blocks_at_the_top(root)
        .filter_map(|group| mapping.read_group(&group, &mut mapped_tables))
        .collect();
    let notes = blocks_at_the_top(root)
        .map(|note| mapping.read_sticky_note(&note))
        .collect();
    mapping.add_records(&mut mapped_tables, blocks_at_the_top(root));
    let project = blocks_at_the_top(root)
        .next()
        .map(|project| groups_and_notes::read_project(&project));
    MappedText {
        project,
        schema: SchemaSection {
            schemas: mapping.schemas,
            enums: mapping.enums,
            tables: mapped_tables
                .into_iter()
                .map(|mapped_table| mapped_table.table)
                .collect(),
            relationships,
            groups,
            notes,
        },
    }
}

/// A table while it is mapped, with the block it comes from.
struct MappedTable {
    syntax: TableSyntax,
    qualified_name: QualifiedName,
    table: Table,
    /// The id of each column by its name.
    column_ids: HashMap<String, Id>,
    /// The `ref` settings of its columns, in order.
    column_relationships: Vec<ColumnRelationship>,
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

/// The last part of a name, when it is not empty.
fn last_name(name: Option<NameSyntax>) -> Option<String> {
    name?.parts().pop().filter(|name| !name.is_empty())
}

/// The comment of a block. Its header comes first in the text, so a note in the body wins.
fn comment_of(notes: impl Iterator<Item = NoteSyntax>, settings: &[SettingSyntax]) -> String {
    notes
        .filter_map(|note| note.text())
        .last()
        .or_else(|| setting_text(settings, "note"))
        .unwrap_or_default()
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
    table_lookup: TableLookup,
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
            table_lookup: TableLookup::default(),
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
