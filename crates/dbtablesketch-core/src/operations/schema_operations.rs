//! Schema (namespace) and enum operations (`schema-operations.ts` in the TypeScript core).
//! Deleting a schema moves its tables and enums to the dialect's default schema; deleting an enum
//! still used by columns fails with `conflict`.

use serde_json::{Map, Value};

use super::delete_objects::{delete_enum, delete_schema};
use super::enum_casts::{EnumTypeName, rename_enum_in_defaults};
use super::{Operation, OperationContext};
use crate::document_lookup::{
    require_enum, require_schema, require_schema_reference, require_unused_ids,
};
use crate::field_checks::{
    ENUM_FIELD_CHECKS, SCHEMA_FIELD_CHECKS, check_fields, is_non_empty_text, with_field_changes,
    with_fields,
};
use crate::model::{ColumnType, Diagram, Enum, Id, Schema};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::schema_names::{is_default_schema_name, schema_name_key};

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

/// Refuses with `conflict` a name that is the dialect's default schema or another schema of the
/// diagram, as the dialect compares them (DB-09.2; `requireFreeSchemaName`).
fn require_free_schema_name(
    document: &Diagram,
    name: &str,
    own_id: Option<&str>,
) -> Result<(), CoreFailure> {
    let dialect = document.dialect;
    if is_default_schema_name(dialect, name) {
        return Err(CoreFailure::new(
            ErrorCode::Conflict,
            format!(
                "{} is the default schema of {}, so no other schema can have its name",
                name.trim(),
                dialect.display_name()
            ),
        ));
    }
    let key = schema_name_key(dialect, name);
    let taken = document.schema.schemas.iter().find(|namespace| {
        own_id != Some(namespace.id.as_str()) && schema_name_key(dialect, &namespace.name) == key
    });
    match taken {
        Some(namespace) => Err(CoreFailure::new(
            ErrorCode::Conflict,
            format!("The diagram already has a schema named {}", namespace.name),
        )),
        None => Ok(()),
    }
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
        require_free_schema_name(context.document, &name, None)?;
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

/// `schema.update { id, set }`. Defaults that cast to the schema's enums follow its name.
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
        let schemas = &document.schema.schemas;
        // The tables in a renamed schema show its name before theirs.
        let mut renamed_tables: Vec<Id> = Vec::new();
        if updated.name != schemas[schema_position].name {
            require_free_schema_name(document, &updated.name, Some(&schema_id))?;
            let tables = document.schema.tables.iter();
            renamed_tables.extend(
                tables
                    .filter(|table| table.schema_id.as_ref() == Some(&schema_id))
                    .map(|table| table.id.clone()),
            );
        }
        let enums_before: Vec<(Id, EnumTypeName)> = document
            .schema
            .enums
            .iter()
            .filter(|named_enum| named_enum.schema_id.as_ref() == Some(&schema_id))
            .map(|named_enum| {
                let before = EnumTypeName::of(named_enum, schemas);
                (named_enum.id.clone(), before)
            })
            .collect();
        let new_schema_name = updated.name.clone();
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.schemas[schema_position],
            updated,
        );
        for (enum_id, before) in enums_before {
            let after = EnumTypeName {
                schema_name: Some(new_schema_name.clone()),
                name: before.name.clone(),
            };
            rename_enum_in_defaults(context, &enum_id, &before, &after);
        }
        context.change.touch([schema_id.as_str()]);
        context
            .change
            .touch(renamed_tables.iter().map(String::as_str));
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
        context.change.touch([enum_id.as_str()]);
        context
            .change
            .touch(tables_using_it.iter().map(String::as_str));
        rename_enum_in_defaults(context, &enum_id, &before, &after);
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
