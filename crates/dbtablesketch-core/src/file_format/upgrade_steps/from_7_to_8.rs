//! Format version 7 to 8 (2026-12-25, CM-13), as `upgrade-steps/from-7-to-8.ts`:
//! `settings.code_relationships` says where code mode writes a relationship. Every older diagram's
//! code has it as a `Ref` of its own: `separate`.

use serde_json::Value;

use crate::file_format::UpgradeStep;

/// Format version 7 to 8: `code_relationships`, where code mode writes a relationship.
#[derive(Debug, Clone, Copy, Default)]
pub struct FromVersion7To8;

impl UpgradeStep for FromVersion7To8 {
    fn source_version(&self) -> u32 {
        7
    }

    fn summary(&self) -> &str {
        "settings.code_relationships, where code mode writes relationships; separate as before"
    }

    fn upgrade(&self, mut document: Value) -> Value {
        let settings = document.get_mut("settings").and_then(Value::as_object_mut);
        if let Some(settings) = settings {
            settings.insert("code_relationships".to_string(), Value::from("separate"));
        }
        document
    }
}
