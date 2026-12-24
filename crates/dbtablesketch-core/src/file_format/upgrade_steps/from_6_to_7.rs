//! Format version 6 to 7 (2026-12-24, CM-03.7), as `upgrade-steps/from-6-to-7.ts`: a diagram keeps
//! its code mode text in `dbml_text`. No older diagram was edited as code, so it has none: null.

use serde_json::Value;

use crate::file_format::UpgradeStep;

/// Format version 6 to 7: `dbml_text`, the code mode text, null until the first edit as code.
#[derive(Debug, Clone, Copy, Default)]
pub struct FromVersion6To7;

impl UpgradeStep for FromVersion6To7 {
    fn source_version(&self) -> u32 {
        6
    }

    fn summary(&self) -> &str {
        "dbml_text keeps the code mode text; null in older documents"
    }

    fn upgrade(&self, mut document: Value) -> Value {
        if let Some(fields) = document.as_object_mut() {
            fields.insert("dbml_text".to_string(), Value::Null);
        }
        document
    }
}
