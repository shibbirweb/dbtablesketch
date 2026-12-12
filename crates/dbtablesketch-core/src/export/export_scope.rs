//! The export scope (EX-01.2; `export-scope.ts`): the whole diagram, or the chosen tables, groups
//! and notes with the relationships between them; relationships to tables outside the scope are
//! left out. The cut is the one copying makes ([`build_clipboard`]).

use std::borrow::Cow;

use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::clipboard::build_clipboard;
use crate::model::{Diagram, Layout, SchemaSection};
use crate::protocol::{CoreFailure, ErrorCode};

/// The objects of one cut list, typed again.
fn typed_objects<Object: DeserializeOwned>(values: Vec<Value>) -> Result<Vec<Object>, CoreFailure> {
    values
        .into_iter()
        .map(serde_json::from_value)
        .collect::<Result<_, _>>()
        .map_err(|error| {
            CoreFailure::new(
                ErrorCode::Internal,
                format!("The export scope could not be read back: {error}"),
            )
        })
}

/// The diagram cut to `scope` (`scopedDocument`): `"all"` is the diagram as it is; `{ ids }` keeps
/// every other field of the diagram with the cut's schema and layout.
pub fn scoped_document<'document>(
    document: &'document Diagram,
    scope: Option<&Value>,
) -> Result<Cow<'document, Diagram>, CoreFailure> {
    if scope.and_then(Value::as_str) == Some("all") {
        return Ok(Cow::Borrowed(document));
    }
    let Some(ids) = scope
        .and_then(Value::as_object)
        .and_then(|scope| scope.get("ids"))
        .and_then(Value::as_array)
    else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "export needs a scope: \"all\" or { ids }",
        ));
    };
    let cut = build_clipboard(document, ids, "export")?;
    let schema = SchemaSection {
        schemas: typed_objects(cut.schema.schemas)?,
        enums: typed_objects(cut.schema.enums)?,
        tables: typed_objects(cut.schema.tables)?,
        relationships: typed_objects(cut.schema.relationships)?,
        groups: typed_objects(cut.schema.groups)?,
        notes: typed_objects(cut.schema.notes)?,
    };
    let layout = Layout {
        tables: cut.layout.tables,
        groups: cut.layout.groups,
        notes: cut.layout.notes,
        relationships: cut.layout.relationships,
    };
    Ok(Cow::Owned(Diagram {
        schema,
        layout,
        ..document.clone()
    }))
}
