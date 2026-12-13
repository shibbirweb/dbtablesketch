//! What every render call needs once per document state: key columns, plain index columns,
//! relationship counts and the named enums (`RenderContext` in `render-data.ts`).

use std::collections::{HashMap, HashSet};

use crate::column_type_text::type_parameter_text;
use crate::geometry::{IndexEntries, ViewOptions};
use crate::model::{ColumnType, Diagram, Dialect, IndexKind, IndexPart};

/// The document state render data is built from, with the lookups every table needs.
#[derive(Debug)]
pub struct RenderContext<'document> {
    /// The document being drawn.
    pub document: &'document Diagram,
    /// View options from `view.set`.
    pub view: ViewOptions,
    /// Columns a relationship's `from` side names.
    pub foreign_key_columns: HashSet<&'document str>,
    /// Columns with the primary key flag or in a primary index.
    pub primary_key_columns: HashSet<&'document str>,
    /// Columns that alone make a plain index: the Index key type (IX-01).
    pub indexed_columns: HashSet<&'document str>,
    /// The number of relationships touching each table.
    pub relationship_counts: HashMap<&'document str, usize>,
    /// Each table's index entry, found without searching the lists for each table.
    pub index_entries: IndexEntries<'document>,
    enum_names: HashMap<&'document str, &'document str>,
    enum_values: HashMap<&'document str, Vec<String>>,
}

impl<'document> RenderContext<'document> {
    /// The lookups for `document` drawn with `view`.
    pub fn new(document: &'document Diagram, view: ViewOptions) -> Self {
        let schema = &document.schema;
        let mut foreign_key_columns = HashSet::new();
        let mut relationship_counts: HashMap<&str, usize> = HashMap::new();
        for relationship in &schema.relationships {
            foreign_key_columns.extend(relationship.from.column_ids.iter().map(String::as_str));
            let from_table = relationship.from.table_id.as_str();
            let to_table = relationship.to.table_id.as_str();
            *relationship_counts.entry(from_table).or_default() += 1;
            if to_table != from_table {
                *relationship_counts.entry(to_table).or_default() += 1;
            }
        }
        let mut primary_key_columns = HashSet::new();
        let mut indexed_columns = HashSet::new();
        for table in &schema.tables {
            primary_key_columns.extend(
                table
                    .columns
                    .iter()
                    .filter(|column| column.primary_key)
                    .map(|column| column.id.as_str()),
            );
            for index in &table.indexes {
                if let [IndexPart::Column { column_id, .. }] = index.parts.as_slice()
                    && index.kind == IndexKind::Index
                {
                    indexed_columns.insert(column_id.as_str());
                }
                if index.kind == IndexKind::Primary {
                    for part in &index.parts {
                        if let IndexPart::Column { column_id, .. } = part {
                            primary_key_columns.insert(column_id.as_str());
                        }
                    }
                }
            }
        }
        let enum_names = schema
            .enums
            .iter()
            .map(|named_enum| (named_enum.id.as_str(), named_enum.name.as_str()))
            .collect();
        let enum_values = schema
            .enums
            .iter()
            .map(|named_enum| {
                let values = named_enum
                    .values
                    .iter()
                    .map(|value| value.name.clone())
                    .collect();
                (named_enum.id.as_str(), values)
            })
            .collect();
        Self {
            document,
            view,
            index_entries: IndexEntries::new(document, view),
            foreign_key_columns,
            primary_key_columns,
            indexed_columns,
            relationship_counts,
            enum_names,
            enum_values,
        }
    }

    /// MySQL and MariaDB write `unsigned` after a number type.
    fn is_mysql(&self) -> bool {
        matches!(self.document.dialect, Dialect::Mysql | Dialect::Mariadb)
    }

    /// A column type as people read it: `varchar(255)`, `enum('a', 'b')`, `text[]`, an enum's
    /// name (`formatType`).
    pub fn format_type(&self, column_type: &ColumnType) -> String {
        format_column_type(column_type, &self.enum_names)
    }

    /// The type as the canvas shows it, as the design preview writes it: inline enum values
    /// without spaces, `enum()` for an enum without values yet, and `unsigned` after an unsigned
    /// number type on MySQL and MariaDB (`canvasType`).
    pub fn canvas_type(&self, column_type: &ColumnType, is_unsigned: bool) -> String {
        if let ColumnType::Named {
            name,
            array_dims,
            values: Some(values),
            ..
        } = column_type
        {
            let quoted: Vec<String> = values.iter().map(|value| quoted_value(value)).collect();
            return format!("{name}({}){}", quoted.join(","), array_suffix(*array_dims));
        }
        let unsigned = if is_unsigned && self.is_mysql() {
            "\u{a0}unsigned"
        } else {
            ""
        };
        format!("{}{unsigned}", self.format_type(column_type))
    }

    /// An enum or set column's values, its own or its named enum's; `None` for other types.
    pub fn enum_values_of(&self, column_type: &ColumnType) -> Option<Vec<String>> {
        match column_type {
            ColumnType::NamedEnum { enum_id, .. } => Some(
                self.enum_values
                    .get(enum_id.as_str())
                    .cloned()
                    .unwrap_or_default(),
            ),
            ColumnType::Named { values, .. } => values.clone(),
        }
    }
}

/// A column type as people read it: `varchar(255)`, `enum('a', 'b')`, `text[]`, a named enum's
/// name looked up in `enum_names` by id, or `enum` when it is not there (`formatType`). The DBML
/// writer uses it too.
pub fn format_column_type(column_type: &ColumnType, enum_names: &HashMap<&str, &str>) -> String {
    match column_type {
        ColumnType::NamedEnum {
            enum_id,
            array_dims,
        } => {
            let name = enum_names.get(enum_id.as_str()).unwrap_or(&"enum");
            format!("{name}{}", array_suffix(*array_dims))
        }
        ColumnType::Named {
            name,
            params,
            array_dims,
            values,
        } => {
            let parts: Vec<String> = match values {
                Some(values) => values.iter().map(|value| quoted_value(value)).collect(),
                None => params.iter().map(type_parameter_text).collect(),
            };
            let parts_text = if parts.is_empty() {
                String::new()
            } else {
                format!("({})", parts.join(", "))
            };
            format!("{name}{parts_text}{}", array_suffix(*array_dims))
        }
    }
}

/// `[]` once per array dimension.
fn array_suffix(array_dims: u32) -> String {
    "[]".repeat(array_dims as usize)
}

/// An enum value in single quotes, with its own quotes doubled.
fn quoted_value(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

#[cfg(test)]
mod tests {
    use serde_json::Map;

    use super::*;
    use crate::defaults::{NewDiagram, new_diagram};
    use crate::model::TypeParameter;

    /// An empty MySQL diagram, where unsigned number types show `unsigned`.
    fn empty_mysql_diagram() -> Diagram {
        new_diagram(NewDiagram {
            id: "d-shop".to_string(),
            name: "Shop".to_string(),
            dialect: Dialect::Mysql,
            settings: &Map::new(),
            now: "2026-12-12T00:00:00.000Z".to_string(),
            app_version: "0.0.0".to_string(),
        })
        .expect("a diagram")
    }

    fn named(name: &str, params: Vec<TypeParameter>, values: Option<Vec<&str>>) -> ColumnType {
        ColumnType::Named {
            name: name.to_string(),
            params,
            array_dims: 0,
            values: values.map(|values| values.into_iter().map(str::to_string).collect()),
        }
    }

    #[test]
    fn writes_types_as_the_typescript_core_does() {
        let document = empty_mysql_diagram();
        let context = RenderContext::new(&document, ViewOptions::default());
        let decimal = named(
            "decimal",
            vec![TypeParameter::Number(19.0), TypeParameter::Number(2.0)],
            None,
        );
        assert_eq!(context.format_type(&decimal), "decimal(19, 2)");
        assert_eq!(
            context.canvas_type(&decimal, true),
            "decimal(19, 2)\u{a0}unsigned"
        );
        let sizes = named("enum", vec![], Some(vec!["small", "it's"]));
        assert_eq!(context.format_type(&sizes), "enum('small', 'it''s')");
        assert_eq!(context.canvas_type(&sizes, true), "enum('small','it''s')");
        assert_eq!(
            context.canvas_type(&named("enum", vec![], Some(vec![])), false),
            "enum()"
        );
        assert_eq!(context.enum_values_of(&decimal), None);
        let unknown_enum = ColumnType::NamedEnum {
            enum_id: "e-gone".to_string(),
            array_dims: 2,
        };
        assert_eq!(context.format_type(&unknown_enum), "enum[][]");
        assert_eq!(context.enum_values_of(&unknown_enum), Some(vec![]));
    }
}
