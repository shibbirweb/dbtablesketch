//! Diagram operations (`diagram-operations.ts` in the TypeScript core): name and description,
//! the editor settings and the dialect.

use serde_json::{Map, Value};

use super::{Operation, OperationContext};
use crate::dialect_conversion::change_dialect;
use crate::field_checks::{
    DIAGRAM_FIELD_CHECKS, SETTINGS_FIELD_CHECKS, check_fields, with_field_changes,
};
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};

/// `diagram.update { set }`: the diagram's name and description.
pub struct DiagramUpdate;

impl Operation for DiagramUpdate {
    fn name(&self) -> &'static str {
        "diagram.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let fields = check_fields(
            operation.get("set").unwrap_or(&Value::Null),
            &DIAGRAM_FIELD_CHECKS,
            "diagram.update",
        )?;
        for (key, value) in fields {
            let text = value.as_str().unwrap_or_default().to_string();
            if key == "name" {
                context
                    .recorder
                    .replace(context.document, |document| &mut document.name, text);
            } else {
                context.recorder.replace(
                    context.document,
                    |document| &mut document.description,
                    text,
                );
            }
        }
        let diagram_id = context.document.id.clone();
        context.change.touch([diagram_id.as_str()]);
        Ok(())
    }
}

/// `settings.update { set }`: the diagram's editor settings.
pub struct SettingsUpdate;

impl Operation for SettingsUpdate {
    fn name(&self) -> &'static str {
        "settings.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let updated = with_field_changes(
            &context.document.settings,
            operation.get("set"),
            &SETTINGS_FIELD_CHECKS,
            "settings.update",
        )?;
        context
            .recorder
            .replace(context.document, |document| &mut document.settings, updated);
        let diagram_id = context.document.id.clone();
        context.change.touch([diagram_id.as_str()]);
        Ok(())
    }
}

/// `dialect.change { dialect }`: converts types, defaults and enums to the dialect and reports
/// inexact types (DB-14).
pub struct DialectChange;

impl Operation for DialectChange {
    fn name(&self) -> &'static str {
        "dialect.change"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let given = operation.get("dialect");
        let Some(dialect) = given
            .filter(|given| given.is_string())
            .and_then(|given| serde_json::from_value::<Dialect>(given.clone()).ok())
        else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                format!("dialect.change: unknown dialect {}", javascript_text(given)),
            ));
        };
        let report = change_dialect(context, dialect)?;
        context.change.set_dialect_change(report);
        Ok(())
    }
}
