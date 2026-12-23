//! Schema (namespace) and enum operations (`schema-operations.ts` in the TypeScript core).
//! Deleting a schema moves its tables and enums to the dialect's default schema; deleting an enum
//! still used by columns fails with `conflict`.

use serde_json::{Map, Value};

use super::delete_objects::{delete_enum, delete_schema};
use super::enum_casts::{EnumTypeName, column_default_with_renamed_enum};
use super::{Operation, OperationContext};
use crate::document_lookup::{
    require_enum, require_schema, require_schema_reference, require_unused_ids,
};
use crate::field_checks::{
    ENUM_FIELD_CHECKS, SCHEMA_FIELD_CHECKS, check_fields, is_non_empty_text, with_field_changes,
    with_fields,
};
use crate::model::{ColumnType, Enum, Id, Schema};
use crate::protocol::{CoreFailure, ErrorCode};

/// A new object's id and its other fields (`requireNew`): it must be an object with a non-empty
/// `id`.
fn require_new(
    value: Option<&Value>,
    place: &str,
) -> Result<(Id, Map<String, Value>), CoreFailure> {
    let Some(given) = value.and_then(Value::as_object) else {
        return Err(missing_id(place));
    };
    let Some(id) = given
        .get("id")
        .filter(|id| is_non_empty_text(id))
        .and_then(Value::as_str)
    else {
        return Err(missing_id(place));
    };
    let mut fields = given.clone();
    fields.remove("id");
    Ok((id.to_string(), fields))
}

fn missing_id(place: &str) -> CoreFailure {
    CoreFailure::new(
        ErrorCode::InvalidOp,
        format!("{place}: a new object needs an id"),
    )
}

/// The checked `name` of a new schema or enum; `kind` names it in the message.
fn require_name(
    fields: &Map<String, Value>,
    place: &str,
    kind: &str,
) -> Result<String, CoreFailure> {
    fields
        .get("name")
        .filter(|name| is_non_empty_text(name))
        .and_then(Value::as_str)
        .map(str::to_string)
        .ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::InvalidOp,
                format!("{place}: a new {kind} needs a name"),
            )
        })
}

/// `schema.add { schema }`.
pub struct SchemaAdd;

impl Operation for SchemaAdd {
    fn name(&self) -> &'static str {
        "schema.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let (id, fields) = require_new(operation.get("schema"), "schema.add")?;
        let fields = Value::Object(fields);
        let fields = check_fields(&fields, &SCHEMA_FIELD_CHECKS, "schema.add")?;
        let name = require_name(fields, "schema.add", "schema")?;
        require_unused_ids(context.document, [id.as_str()])?;
        let comment = fields
            .get("comment")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        let namespace = Schema {
            id: id.clone(),
            name,
            comment,
        };
        let end = context.document.schema.schemas.len();
        context.recorder.insert_at(
            context.document,
            |document| &mut document.schema.schemas,
            end,
            namespace,
        );
        context.change.touch([id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `schema.update { id, set }`.
pub struct SchemaUpdate;

impl Operation for SchemaUpdate {
    fn name(&self) -> &'static str {
        "schema.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let schema_position = require_schema(document, operation.get("id"))?;
        let updated = with_field_changes(
            &document.schema.schemas[schema_position],
            operation.get("set"),
            &SCHEMA_FIELD_CHECKS,
            "schema.update",
        )?;
        let schema_id = updated.id.clone();
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.schemas[schema_position],
            updated,
        );
        context.change.touch([schema_id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `schema.delete { id }`: its tables and enums move to the default schema.
pub struct SchemaDelete;

impl Operation for SchemaDelete {
    fn name(&self) -> &'static str {
        "schema.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        delete_schema(context, operation.get("id"))
    }
}

/// `enum.add { enum }`.
pub struct EnumAdd;

impl Operation for EnumAdd {
    fn name(&self) -> &'static str {
        "enum.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let (id, fields) = require_new(operation.get("enum"), "enum.add")?;
        let fields = Value::Object(fields);
        let fields = check_fields(&fields, &ENUM_FIELD_CHECKS, "enum.add")?;
        let name = require_name(fields, "enum.add", "enum")?;
        require_unused_ids(context.document, [id.as_str()])?;
        let defaults = Enum {
            id: id.clone(),
            schema_id: None,
            name,
            values: Vec::new(),
            comment: String::new(),
        };
        let named_enum = with_fields(&defaults, fields, "enum.add")?;
        require_schema_reference(context.document, named_enum.schema_id.as_deref())?;
        let end = context.document.schema.enums.len();
        context.recorder.insert_at(
            context.document,
            |document| &mut document.schema.enums,
            end,
            named_enum,
        );
        context.change.touch([id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `enum.update { id, set }`. Columns show the enum's name, so tables using it are touched too, and
/// defaults that cast to the enum follow its name.
pub struct EnumUpdate;

impl Operation for EnumUpdate {
    fn name(&self) -> &'static str {
        "enum.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let enum_position = require_enum(document, operation.get("id"))?;
        let updated = with_field_changes(
            &document.schema.enums[enum_position],
            operation.get("set"),
            &ENUM_FIELD_CHECKS,
            "enum.update",
        )?;
        require_schema_reference(document, updated.schema_id.as_deref())?;
        let enum_id = updated.id.clone();
        let schemas = &document.schema.schemas;
        let before = EnumTypeName::of(&document.schema.enums[enum_position], schemas);
        let after = EnumTypeName::of(&updated, schemas);
        let mut new_defaults = Vec::new();
        for (table_position, table) in document.schema.tables.iter().enumerate() {
            for (column_position, column) in table.columns.iter().enumerate() {
                if !matches!(&column.column_type, ColumnType::NamedEnum { enum_id: used, .. } if *used == enum_id)
                {
                    continue;
                }
                let new_default =
                    column_default_with_renamed_enum(column.default.as_ref(), &before, &after);
                if new_default.is_some() {
                    new_defaults.push((table_position, column_position, new_default));
                }
            }
        }
        let tables_using_it: Vec<Id> = document
            .schema
            .tables
            .iter()
            .filter(|table| {
                table.columns.iter().any(|column| {
                    matches!(&column.column_type, ColumnType::NamedEnum { enum_id: used, .. } if *used == enum_id)
                })
            })
            .map(|table| table.id.clone())
            .collect();
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.enums[enum_position],
            updated,
        );
        for (table_position, column_position, new_default) in new_defaults {
            context.recorder.replace(
                context.document,
                move |document| {
                    &mut document.schema.tables[table_position].columns[column_position].default
                },
                new_default,
            );
        }
        context.change.touch([enum_id.as_str()]);
        context
            .change
            .touch(tables_using_it.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `enum.delete { id }`: refused with `conflict` while columns use the enum.
pub struct EnumDelete;

impl Operation for EnumDelete {
    fn name(&self) -> &'static str {
        "enum.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        delete_enum(context, operation.get("id"))
    }
}
