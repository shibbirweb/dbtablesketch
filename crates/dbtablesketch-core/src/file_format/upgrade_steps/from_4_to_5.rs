//! Format version 4 to 5 (2026-12-06, EX-02.2), as `upgrade-steps/from-4-to-5.ts`: a column part
//! of an index may carry `length`, a MySQL prefix length. Every version 4 document is a valid
//! version 5 document, so the step only moves the version on.

use serde_json::Value;

use crate::file_format::UpgradeStep;

/// Format version 4 to 5: a column index part may hold a MySQL prefix length.
#[derive(Debug, Clone, Copy, Default)]
pub struct FromVersion4To5;

impl UpgradeStep for FromVersion4To5 {
    fn source_version(&self) -> u32 {
        4
    }

    fn summary(&self) -> &str {
        "A column index part may hold a MySQL prefix length (length)"
    }

    fn upgrade(&self, document: Value) -> Value {
        document
    }
}
