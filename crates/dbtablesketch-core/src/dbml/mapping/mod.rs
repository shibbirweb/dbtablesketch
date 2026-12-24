//! From a parsed DBML text to the model's schema (`06-data-model.md`, Mapping to other formats).
//!
//! It works on broken text too: what cannot be read is left out, and what the file format
//! refuses (an empty name, a color with four digits) counts as such. Names can be used before
//! their block, so it goes over the text three times: the names of tables and enums, the tables'
//! columns, then what refers to tables and columns.

mod groups_and_notes;
mod one_table;
mod outside_relationships;
mod problems;
mod records;
mod relationships;
mod table_lookup;
mod tables;

use std::collections::HashMap;

use rowan::{TextRange, TextSize};

use super::parser::ParsedText;
use super::syntax_tree::NodeView;
use super::syntax_view::{
    EnumSyntax, NameSyntax, NamedSyntax, NoteSyntax, SettingSyntax, SyntaxView, SyntaxWithSettings,
    TableSyntax, WrittenName, blocks_at_the_top, dotted_text, range_of_names,
};
use super::type_text::TypeNames;
use crate::model::{Dialect, Enum, EnumValue, Id, Schema, SchemaSection, Table};

pub(super) use one_table::{known_enum_id, map_table_alone, table_links};
pub use outside_relationships::OutsideRelationship;
pub use problems::{DefinedKind, MappingProblem, MappingProblemKind, similar_name};
use relationships::ColumnRelationship;
pub(super) use relationships::{linked_columns, linked_ends};
pub(super) use table_lookup::TableLookup;

/// DBML's default schema, which is the diagram's own in every dialect (D15 of the dbml-parser
/// plan).
pub(super) const DEFAULT_SCHEMA_NAME: &str = "public";

/// What a text says, as the model holds it.
#[derive(Clone, Debug, PartialEq)]
pub struct MappedText {
    /// What the first `Project` block says.
    pub project: Option<ProjectDetails>,
    /// The database objects.
    pub schema: SchemaSection,
    /// What was left out or changed, in no order.
    pub problems: Vec<MappingProblem>,
    /// Foreign keys to tables the text does not have, each of them in `problems` too.
    pub outside_relationships: Vec<OutsideRelationship>,
}

/// What a `Project` block says about the whole diagram, as written.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ProjectDetails {
    /// The project's name.
    pub name: Option<String>,
    /// Its `Note`.
    pub note: Option<String>,
    /// Its `database_type`, which is only told, never applied (CM-03.8).
    pub database_type: Option<String>,
}

/// Maps a parsed text to the model, with types read as `dialect` has them.
pub fn map_to_schema(parsed: &ParsedText, dialect: Dialect) -> MappedText {
    let mut mapping = Mapping::new(dialect);
    let mut mapped_tables: Vec<MappedTable> = Vec::new();
    for block in NodeView::new(&parsed.tree).children() {
        if let Some(table) = TableSyntax::cast(block) {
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
    mapping.check_aliases(&mapped_tables);
    for mapped_table in &mut mapped_tables {
        mapping.fill_table(mapped_table);
    }
    for mapped_table in &mut mapped_tables {
        mapping.add_indexes(mapped_table);
    }
    let root = &parsed.tree;
    let relationships = mapping.read_relationships(&mapped_tables, blocks_at_the_top(root));
    let groups = mapping.read_groups(&mut mapped_tables, blocks_at_the_top(root));
    let notes = blocks_at_the_top(root)
        .map(|note| mapping.read_sticky_note(&note))
        .collect();
    mapping.add_records(&mut mapped_tables, blocks_at_the_top(root));
    let project = mapping.read_first_project(blocks_at_the_top(root));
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
        problems: mapping.problems,
        outside_relationships: mapping.outside_relationships,
    }
}

/// A table while it is mapped, with the block it comes from.
struct MappedTable<'tree> {
    syntax: TableSyntax<'tree>,
    qualified_name: QualifiedName,
    table: Table,
    /// Each column by its name.
    columns_by_name: HashMap<String, NamedColumn>,
    /// The `ref` settings of its columns, in order.
    column_relationships: Vec<ColumnRelationship<'tree>>,
}

/// The column a name means, and where the name stands for the first time.
struct NamedColumn {
    id: Id,
    first_place: TextSize,
}

/// The name of a table or an enum with its schema, `None` for the diagram's own.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub(super) struct QualifiedName {
    pub(super) schema_name: Option<String>,
    pub(super) name: String,
}

impl QualifiedName {
    /// The last two parts of a name; `None` when the name itself is empty.
    pub(super) fn from_parts(mut parts: Vec<String>) -> Option<Self> {
        let name = parts.pop().filter(|name| !name.is_empty())?;
        let schema_name = parts.pop().filter(|schema_name| {
            !schema_name.is_empty() && schema_name.as_str() != DEFAULT_SCHEMA_NAME
        });
        Some(Self { schema_name, name })
    }

    /// The name as a text can write it, without quotes.
    fn text(&self) -> String {
        match &self.schema_name {
            Some(schema_name) => format!("{schema_name}.{}", self.name),
            None => self.name.clone(),
        }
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
fn comment_of<'tree>(
    notes: impl Iterator<Item = NoteSyntax<'tree>>,
    settings: &[SettingSyntax],
) -> String {
    notes
        .filter_map(|note| note.text())
        .last()
        .or_else(|| setting_text(settings, "note"))
        .unwrap_or_default()
}

/// The last setting of this name.
fn last_setting<'settings, 'tree>(
    settings: &'settings [SettingSyntax<'tree>],
    name: &str,
) -> Option<&'settings SettingSyntax<'tree>> {
    settings.iter().rfind(|setting| setting.name() == name)
}

/// The text the last setting of this name gives.
fn setting_text(settings: &[SettingSyntax], name: &str) -> Option<String> {
    last_setting(settings, name)?.value()?.text()
}

/// A name that only one thing of its kind can have.
#[derive(PartialEq, Eq, Hash)]
struct DefinedName {
    defined: DefinedKind,
    /// The enum of a value.
    owner_id: Option<Id>,
    name: QualifiedName,
}

/// What the mapping has made so far, and its lookups by name.
struct Mapping {
    type_names: TypeNames,
    /// How many ids it gave.
    id_count: usize,
    schemas: Vec<Schema>,
    schema_ids: HashMap<String, Id>,
    enums: Vec<Enum>,
    enum_ids: HashMap<QualifiedName, Id>,
    /// The enum of each name, whatever its schema; `None` when several schemas have one.
    only_enum_ids: HashMap<String, Option<Id>>,
    table_lookup: TableLookup,
    /// Where each name stands for the first time.
    first_places: HashMap<DefinedName, TextSize>,
    problems: Vec<MappingProblem>,
    /// How many missing names were compared with the known ones.
    suggestion_count: usize,
    outside_relationships: Vec<OutsideRelationship>,
}

/// How many missing names of a text get a suggestion. Each is compared with up to 500 names, so
/// in 10 MB of names that do not exist the search would take longer than all the rest.
const LARGEST_SUGGESTION_COUNT: usize = 1_000;

impl Mapping {
    fn new(dialect: Dialect) -> Self {
        Self {
            type_names: TypeNames::new(dialect),
            id_count: 0,
            schemas: Vec::new(),
            schema_ids: HashMap::new(),
            enums: Vec::new(),
            enum_ids: HashMap::new(),
            only_enum_ids: HashMap::new(),
            table_lookup: TableLookup::default(),
            first_places: HashMap::new(),
            problems: Vec::new(),
            suggestion_count: 0,
            outside_relationships: Vec::new(),
        }
    }

    /// Whether one more missing name may be compared with the known ones.
    fn takes_suggestion(&mut self) -> bool {
        self.suggestion_count += 1;
        self.suggestion_count <= LARGEST_SUGGESTION_COUNT
    }

    fn report(&mut self, range: TextRange, kind: MappingProblemKind) {
        self.problems.push(MappingProblem { range, kind });
    }

    /// Notes where a name is defined, and reports it when something of its kind has it already.
    fn define(&mut self, defined: DefinedKind, owner_id: Option<&Id>, parts: &[WrittenName]) {
        let name_texts = parts.iter().map(|part| part.text.clone()).collect();
        let (Some(name), Some(range)) =
            (QualifiedName::from_parts(name_texts), range_of_names(parts))
        else {
            return;
        };
        let defined_name = DefinedName {
            defined,
            owner_id: owner_id.cloned(),
            name,
        };
        match self.first_places.get(&defined_name).copied() {
            Some(first_place) => self.report(
                range,
                MappingProblemKind::AlreadyDefined {
                    defined,
                    name: dotted_text(parts),
                    first_place,
                },
            ),
            None => {
                self.first_places.insert(defined_name, range.start());
            }
        }
    }

    /// The place in the tables' list of the table these parts name, or a report that there is
    /// none. An empty name is reported where every other one is (`diagnostics/`).
    fn find_table(&mut self, parts: &[WrittenName]) -> Option<usize> {
        let name_texts = parts.iter().map(|part| part.text.clone()).collect();
        let place = self.table_lookup.find(name_texts);
        if place.is_none()
            && parts.iter().all(|part| !part.text.is_empty())
            && let Some(range) = range_of_names(parts)
        {
            let name = dotted_text(parts);
            let similar_name = if self.takes_suggestion() {
                self.table_lookup.similar_name(&name)
            } else {
                None
            };
            self.report(
                range,
                MappingProblemKind::MissingTable { name, similar_name },
            );
        }
        place
    }

    /// The id of the table's column of this name, or a report that it has none.
    fn find_column(&mut self, mapped_table: &MappedTable, column: &WrittenName) -> Option<Id> {
        let known_column = mapped_table.columns_by_name.get(&column.text);
        let column_id = known_column.map(|known| known.id.clone());
        if column_id.is_none() && !column.text.is_empty() {
            self.report_missing_column(mapped_table, column);
        }
        column_id
    }

    fn report_missing_column(&mut self, mapped_table: &MappedTable, column: &WrittenName) {
        let similar_name = if self.takes_suggestion() {
            let column_names = mapped_table.columns_by_name.keys().map(String::as_str);
            similar_name(&column.text, column_names)
        } else {
            None
        };
        self.report(
            column.range,
            MappingProblemKind::MissingColumn {
                table_name: mapped_table.qualified_name.text(),
                column_name: column.text.clone(),
                similar_name,
            },
        );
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
        let Some(name) = syntax.name() else {
            return;
        };
        let Some(qualified_name) = QualifiedName::from_parts(name.parts()) else {
            return;
        };
        self.define(DefinedKind::Enum, None, &name.written_parts());
        let schema_id = self.schema_id(qualified_name.schema_name.as_deref());
        let enum_id = self.next_id();
        let values = syntax
            .values()
            .filter_map(|value| {
                let written_name = value.name()?.written_parts();
                self.define(DefinedKind::EnumValue, Some(&enum_id), &written_name);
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
        self.name_enum(qualified_name, enum_id);
    }

    /// Lets the types of columns name an enum. Of two with the same name and schema, the first one
    /// is meant.
    fn name_enum(&mut self, qualified_name: QualifiedName, enum_id: Id) {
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
        // Most types are no enum, which one look tells.
        if !self.only_enum_ids.contains_key(name_parts.last()?) {
            return None;
        }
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
