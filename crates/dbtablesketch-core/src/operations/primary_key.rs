//! One primary key per table (IX-02.2, `09-core-interface.md`, Operation rules;
//! `requireNoOtherPrimaryKey` in `index-operations.ts`).

use serde_json::{Map, json};

use crate::model::{IndexKind, Table};
use crate::protocol::{CoreFailure, ErrorCode};

/// What a new primary key definition leaves out of the check: the index or column it is.
#[derive(Debug, Clone, Copy, Default)]
pub struct PrimaryKeyException<'id> {
    /// The index being made primary.
    pub index_id: Option<&'id str>,
    /// The column being flagged as the primary key.
    pub column_id: Option<&'id str>,
}

/// Fails with `conflict` when the table already has a primary key besides the exception: a
/// flagged column or a primary index. Files opened with two keep them, and validation reports it.
pub fn require_no_other_primary_key(
    table: &Table,
    except: PrimaryKeyException<'_>,
) -> Result<(), CoreFailure> {
    let flagged = table
        .columns
        .iter()
        .find(|column| column.primary_key && Some(column.id.as_str()) != except.column_id);
    let primary_index = table.indexes.iter().find(|index| {
        index.kind == IndexKind::Primary && Some(index.id.as_str()) != except.index_id
    });
    let existing = match (flagged, primary_index) {
        (Some(flagged), _) => format!("its column {}", flagged.name),
        (None, Some(primary_index)) => format!(
            "a primary key index on {} columns",
            primary_index.parts.len()
        ),
        (None, None) => return Ok(()),
    };
    let mut details = Map::from_iter([("id".to_string(), json!(table.id))]);
    if let Some(flagged) = flagged {
        details.insert("column_id".to_string(), json!(flagged.id));
    }
    Err(CoreFailure::with_details(
        ErrorCode::Conflict,
        format!(
            "Table {} already has a primary key ({existing}); a table can have only one",
            table.name
        ),
        details,
    ))
}
