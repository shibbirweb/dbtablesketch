//! Foreign keys of an import that go to a table on the canvas (IM-13; `links-to-diagram.ts` in
//! the TypeScript core). The parse leaves the ones whose table is not in the input open
//! ([`ParsedImport::outside_foreign_keys`]); here they are looked up by name in the diagram: once
//! for the import log and again when the import is applied, since the diagram can change between
//! the two.

use std::collections::{HashMap, HashSet};

use super::foreign_key_columns::{missing_table_message, relationship_between};
use super::sql::flavor_of_dialect;
use super::{ImportWarning, ImportedForeignKey, ParsedImport};
use crate::defaults::name_key;
use crate::model::{Diagram, Dialect, Id, Relationship, Table};
use crate::schema_names::{schema_keys_by_id, schema_name_key};

/// What the open foreign keys of an import come to in a diagram.
#[derive(Debug, Default)]
pub struct LinksToDiagram {
    /// The relationships: `from` has the parsed ids, `to` the diagram's.
    pub links: Vec<Relationship>,
    /// One log line for each foreign key: linked to a table on the canvas, or why not.
    pub warnings: Vec<ImportWarning>,
}

/// The diagram's tables by name, so no foreign key searches them: by table name key, each with
/// its schema's name key (empty for the diagram's own schema).
struct TablesByName<'diagram> {
    dialect: Dialect,
    tables: HashMap<String, Vec<(String, &'diagram Table)>>,
}

impl<'diagram> TablesByName<'diagram> {
    fn new(document: &'diagram Diagram, leave_out: &HashSet<&str>) -> Self {
        let schema_keys = schema_keys_by_id(document.dialect, &document.schema.schemas);
        let mut tables: HashMap<String, Vec<(String, &Table)>> = HashMap::new();
        for table in &document.schema.tables {
            if leave_out.contains(table.id.as_str()) {
                continue;
            }
            let schema_key = table
                .schema_id
                .as_deref()
                .and_then(|schema_id| schema_keys.get(schema_id))
                .cloned()
                .unwrap_or_default();
            let same_name = tables.entry(name_key(&table.name)).or_default();
            if same_name.iter().all(|(key, _)| *key != schema_key) {
                same_name.push((schema_key, table));
            }
        }
        Self {
            dialect: document.dialect,
            tables,
        }
    }

    /// The tables a written name can mean: the one of its schema; without a schema the one of
    /// the diagram's own schema, else every table of that name.
    fn find(
        &self,
        foreign_key: &ImportedForeignKey,
        is_own_schema: impl Fn(&str) -> bool,
    ) -> Vec<&'diagram Table> {
        let Some(same_name) = self.tables.get(&name_key(&foreign_key.to_table)) else {
            return Vec::new();
        };
        let in_schema = |schema_key: &str| {
            same_name
                .iter()
                .find(|(key, _)| key == schema_key)
                .map(|(_, table)| *table)
        };
        let Some(schema_name) = foreign_key.to_schema.as_deref() else {
            return in_schema("").map_or_else(
                || same_name.iter().map(|(_, table)| *table).collect(),
                |own| vec![own],
            );
        };
        is_own_schema(schema_name)
            .then(|| in_schema(""))
            .flatten()
            .or_else(|| in_schema(&schema_name_key(self.dialect, schema_name)))
            .into_iter()
            .collect()
    }
}

/// Finds the tables on the canvas the import's open foreign keys go to, without `leave_out`.
pub fn links_to_diagram(
    document: &Diagram,
    parsed: &ParsedImport,
    leave_out: &HashSet<&str>,
) -> LinksToDiagram {
    let mut found = LinksToDiagram::default();
    if parsed.outside_foreign_keys.is_empty() {
        return found;
    }
    let flavor = flavor_of_dialect(parsed.dialect);
    let is_own_schema = |schema_name: &str| flavor.is_default_schema(schema_name);
    let diagram_tables = TablesByName::new(document, leave_out);
    let imported_tables: HashMap<&str, &Table> = parsed
        .schema
        .tables
        .iter()
        .map(|table| (table.id.as_str(), table))
        .collect();
    let mut seen: HashSet<(Id, Vec<Id>, Id, Vec<Id>)> = HashSet::new();
    for foreign_key in &parsed.outside_foreign_keys {
        let Some(&from) = imported_tables.get(foreign_key.from_table_id.as_str()) else {
            continue;
        };
        let what = format!("Foreign key on {}", from.name);
        let targets = diagram_tables.find(foreign_key, is_own_schema);
        let message = match targets.as_slice() {
            [] => missing_table_message(
                &what,
                foreign_key.to_schema.as_deref(),
                &foreign_key.to_table,
            ),
            [target] => match relationship_between(from, target, foreign_key) {
                Ok(mut link) => {
                    let is_new = seen.insert((
                        link.from.table_id.clone(),
                        link.from.column_ids.clone(),
                        link.to.table_id.clone(),
                        link.to.column_ids.clone(),
                    ));
                    // The same foreign key written twice (IM-07.1) is imported once.
                    if !is_new {
                        continue;
                    }
                    link.id = format!("link-{}", found.links.len() + 1);
                    found.links.push(link);
                    format!(
                        "Foreign key from {} to {} links to the table on the canvas",
                        from.name, target.name
                    )
                }
                Err(problem) => problem,
            },
            several => format!(
                "{what} refers to table {}, which is on the canvas in {} schemas; it was not imported",
                foreign_key.to_table,
                several.len()
            ),
        };
        found.warnings.push(ImportWarning {
            line: Some(foreign_key.line),
            message,
        });
    }
    found
}
