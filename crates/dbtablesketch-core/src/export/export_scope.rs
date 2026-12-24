//! The export scope (EX-01.2; `export-scope.ts`): the whole diagram, or the chosen tables, groups
//! and notes with the relationships between them; relationships to tables outside the scope are
//! left out. The cut is the one copying makes ([`build_clipboard`]).

use std::borrow::Cow;

use serde_json::Value;

use crate::clipboard::build_clipboard;
use crate::model::{Diagram, Layout};
use crate::protocol::{CoreFailure, ErrorCode};

/// The diagram cut to `scope` (`scopedDocument`): `"all"` is the diagram as it is; `{ ids }` keeps
/// every other field of the diagram with the cut's schema and layout, but not its code mode text,
/// which describes the whole diagram.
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
    let schema = cut.schema.into_schema_section()?;
    let layout = Layout {
        tables: cut.layout.tables,
        groups: cut.layout.groups,
        notes: cut.layout.notes,
        relationships: cut.layout.relationships,
    };
    Ok(Cow::Owned(Diagram {
        schema,
        layout,
        dbml_text: None,
        ..document.clone()
    }))
}
