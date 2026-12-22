//! The order that creates each table after the ones its foreign keys name (EX-03.1;
//! `table-order.ts`), and the foreign keys no order can keep (cycles), which are added once every
//! table exists.

use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};

use crate::model::{Diagram, Relationship, RelationshipKind, Table};

/// The tables in the order of their foreign keys.
#[derive(Debug, Clone, PartialEq)]
pub struct TableOrder<'document> {
    /// Every table of the document, once.
    pub tables: Vec<&'document Table>,
    /// The foreign keys whose table comes before the one they name, in the document's order.
    pub late_foreign_keys: Vec<&'document Relationship>,
}

/// A foreign key between two different tables, with their places in the document.
struct ForeignKey<'document> {
    relationship: &'document Relationship,
    from: usize,
    to: usize,
}

/// The foreign keys that decide the order: not the ones to their own table, and no many-to-many
/// relationship, which is no foreign key.
fn ordering_foreign_keys(document: &Diagram) -> Vec<ForeignKey<'_>> {
    let place_of_table: HashMap<&str, usize> = document
        .schema
        .tables
        .iter()
        .enumerate()
        .map(|(place, table)| (table.id.as_str(), place))
        .collect();
    document
        .schema
        .relationships
        .iter()
        .filter(|relationship| relationship.kind != RelationshipKind::ManyToMany)
        .filter_map(|relationship| {
            let from = *place_of_table.get(relationship.from.table_id.as_str())?;
            let to = *place_of_table.get(relationship.to.table_id.as_str())?;
            (from != to).then_some(ForeignKey {
                relationship,
                from,
                to,
            })
        })
        .collect()
}

/// The tables in the order of their foreign keys. Among the free tables the first in the document
/// goes first; when none is free (a cycle), the first remaining one goes and its foreign keys to
/// the tables still remaining are late.
pub fn tables_by_dependency(document: &Diagram) -> TableOrder<'_> {
    let tables = &document.schema.tables;
    let foreign_keys = ordering_foreign_keys(document);
    // For each table, how many of its foreign keys name a table that has not gone yet, and the
    // tables with a foreign key to it, once per key.
    let mut waiting_keys = vec![0_usize; tables.len()];
    let mut referencing_places: Vec<Vec<usize>> = vec![Vec::new(); tables.len()];
    for foreign_key in &foreign_keys {
        waiting_keys[foreign_key.from] += 1;
        referencing_places[foreign_key.to].push(foreign_key.from);
    }

    let mut free_places: BinaryHeap<Reverse<usize>> = (0..tables.len())
        .filter(|place| waiting_keys[*place] == 0)
        .map(Reverse)
        .collect();
    // Where each table went in the order; `None` while it remains.
    let mut positions: Vec<Option<usize>> = vec![None; tables.len()];
    let mut ordered = Vec::with_capacity(tables.len());
    let mut first_remaining = 0;
    while ordered.len() < tables.len() {
        let place = if let Some(Reverse(place)) = free_places.pop() {
            place
        } else {
            while positions[first_remaining].is_some() {
                first_remaining += 1;
            }
            first_remaining
        };
        positions[place] = Some(ordered.len());
        ordered.push(&tables[place]);
        for &referencing in &referencing_places[place] {
            waiting_keys[referencing] -= 1;
            if waiting_keys[referencing] == 0 && positions[referencing].is_none() {
                free_places.push(Reverse(referencing));
            }
        }
    }
    TableOrder {
        tables: ordered,
        late_foreign_keys: foreign_keys
            .iter()
            .filter(|foreign_key| positions[foreign_key.from] < positions[foreign_key.to])
            .map(|foreign_key| foreign_key.relationship)
            .collect(),
    }
}
