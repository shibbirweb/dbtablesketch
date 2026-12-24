//! Where the tables and relationships of a text stand, by what the text calls them (CM-07), for the
//! jumps between the code and the canvas. A text with mistakes is searched too: what can still be
//! read of it has its place.

use std::ops::Range;

use serde::{Deserialize, Serialize};

use super::edits::{Names, bytes};
use super::mapping::{QualifiedName, linked_ends};
use super::parser::ParsedText;
use super::syntax_tree::NodeView;
use super::syntax_view::{
    EndpointSyntax, NamedSyntax, RelationshipSyntax, SyntaxView, TableSyntax, WrittenName,
    blocks_at_the_top, visible_range,
};
use crate::model::{Id, RelationshipEnd, SchemaSection};

/// One side of a relationship as a text names it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WrittenEnd {
    /// The parts of the table's name, or its alias.
    pub table: Vec<String>,
    /// The columns, in order.
    pub columns: Vec<String>,
}

/// An object of the diagram as a text names it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WrittenObject {
    /// The parts of a table's name.
    Table(Vec<String>),
    /// The two sides of a relationship, as they stand.
    Relationship(WrittenEnd, WrittenEnd),
}

/// A block of a text, or one line of a `Ref` that has several.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WrittenPlace {
    /// The bytes it stands in.
    pub range: Range<usize>,
    /// Where its name starts, or the block when it has none.
    pub name_start: usize,
    /// What it is; `None` for a block that is neither a table nor a relationship.
    pub object: Option<WrittenObject>,
}

fn texts(parts: &[WrittenName]) -> Vec<String> {
    parts.iter().map(|part| part.text.clone()).collect()
}

fn written_end(endpoint: &EndpointSyntax) -> WrittenEnd {
    let (table, columns) = endpoint.table_and_columns();
    WrittenEnd {
        table: texts(&table),
        columns: texts(&columns),
    }
}

fn table_place(table: &TableSyntax) -> WrittenPlace {
    let range = bytes(table.range());
    let name = table.name();
    WrittenPlace {
        name_start: name
            .as_ref()
            .map_or(range.start, |name| bytes(name.range()).start),
        object: name.map(|name| WrittenObject::Table(texts(&name.written_parts()))),
        range,
    }
}

/// The line of a `Ref` that `offset` belongs to: the last one that starts before it, else the first.
fn relationship_place(block: &RelationshipSyntax, offset: usize) -> WrittenPlace {
    let whole = bytes(block.range());
    let mut place = WrittenPlace {
        range: whole.clone(),
        name_start: whole.start,
        object: None,
    };
    for (line_number, line) in block.lines().enumerate() {
        let start = bytes(line.range()).start;
        if line_number > 0 {
            if start > offset {
                place.range.end = start - 1;
                break;
            }
            place.range.start = start;
        }
        place.name_start = start;
        place.object = line
            .left_side()
            .zip(line.right_side())
            .map(|(left, right)| {
                WrittenObject::Relationship(written_end(&left), written_end(&right))
            });
    }
    place
}

/// The block at the byte `offset`, its ends included; `None` between two blocks.
pub fn place_at(parsed: &ParsedText, offset: usize) -> Option<WrittenPlace> {
    let block = NodeView::new(&parsed.tree).children().find(|block| {
        let range = bytes(visible_range(*block));
        range.start <= offset && offset <= range.end
    })?;
    if let Some(table) = TableSyntax::cast(block) {
        return Some(table_place(&table));
    }
    if let Some(relationship) = RelationshipSyntax::cast(block) {
        return Some(relationship_place(&relationship, offset));
    }
    let range = bytes(visible_range(block));
    Some(WrittenPlace {
        name_start: range.start,
        range,
        object: None,
    })
}

/// The block of the table with this name, whose parts are as [`table_name_parts`] gives them.
pub fn place_of_table(parsed: &ParsedText, name_parts: &[String]) -> Option<WrittenPlace> {
    let wanted = QualifiedName::from_parts(name_parts.to_vec())?;
    blocks_at_the_top::<TableSyntax>(&parsed.tree)
        .find(|table| {
            let name = table.name().map(|name| texts(&name.written_parts()));
            name.and_then(QualifiedName::from_parts).as_ref() == Some(&wanted)
        })
        .map(|table| table_place(&table))
}

/// The parts of the name a text has for a table; `None` when the diagram has no such table.
pub fn table_name_parts(schema: &SchemaSection, table_id: &str) -> Option<Vec<String>> {
    let table = schema.tables.iter().find(|table| table.id == table_id)?;
    let schema_id = table.schema_id.as_ref();
    let namespace = schema_id.and_then(|id| schema.schemas.iter().find(|one| one.id == *id));
    let schema_name = namespace.map(|namespace| namespace.name.clone());
    Some(
        schema_name
            .into_iter()
            .chain([table.name.clone()])
            .collect(),
    )
}

/// The id of the object a text means by `written`; `None` when the diagram does not have it.
pub fn id_of_written(schema: &SchemaSection, written: &WrittenObject) -> Option<Id> {
    let names = Names::new(schema);
    let end_of = |end: &WrittenEnd| -> Option<RelationshipEnd> {
        let table = names.table_of(end.table.clone())?;
        let column_id = |name: &String| {
            let mut columns = table.columns.iter();
            columns
                .find(|column| column.name == *name)
                .map(|column| column.id.clone())
        };
        Some(RelationshipEnd {
            table_id: table.id.clone(),
            column_ids: end.columns.iter().map(column_id).collect::<Option<_>>()?,
        })
    };
    match written {
        WrittenObject::Table(parts) => {
            // The name of a block is never an alias or a table of another schema.
            let wanted = QualifiedName::from_parts(parts.clone())?;
            let found = schema.tables.iter().find(|table| {
                table.name == wanted.name
                    && names.schema_name(table.schema_id.as_ref()) == wanted.schema_name.as_deref()
            });
            found.map(|table| table.id.clone())
        }
        WrittenObject::Relationship(left, right) => {
            let (left, right) = (end_of(left)?, end_of(right)?);
            let wanted = linked_ends(&left, &right);
            let mut relationships = schema.relationships.iter();
            relationships
                .find(|one| linked_ends(&one.from, &one.to) == wanted)
                .map(|one| one.id.clone())
        }
    }
}
