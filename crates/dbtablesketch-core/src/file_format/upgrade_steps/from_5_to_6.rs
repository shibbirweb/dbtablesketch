//! Format version 5 to 6 (2026-12-16, DM-03.5), as `upgrade-steps/from-5-to-6.ts`:
//! `settings.autosave_seconds: null` means autosave is off. No app could set `null` before, so a
//! version 5 document's `null` (or a missing value) becomes 20, the default, and a number is kept.

use serde_json::Value;

use crate::file_format::UpgradeStep;

/// The autosave interval a diagram gets when it was saved before autosave could be turned off.
pub const DEFAULT_AUTOSAVE_SECONDS: u64 = 20;

/// Format version 5 to 6: `autosave_seconds: null` means autosave off.
#[derive(Debug, Clone, Copy, Default)]
pub struct FromVersion5To6;

impl UpgradeStep for FromVersion5To6 {
    fn source_version(&self) -> u32 {
        5
    }

    fn summary(&self) -> &str {
        "autosave_seconds null means autosave off; an older null becomes 20"
    }

    fn upgrade(&self, mut document: Value) -> Value {
        let settings = document.get_mut("settings").and_then(Value::as_object_mut);
        if let Some(settings) = settings {
            let has_number = settings
                .get("autosave_seconds")
                .is_some_and(Value::is_number);
            if !has_number {
                settings.insert(
                    "autosave_seconds".to_string(),
                    Value::from(DEFAULT_AUTOSAVE_SECONDS),
                );
            }
        }
        document
    }
}
