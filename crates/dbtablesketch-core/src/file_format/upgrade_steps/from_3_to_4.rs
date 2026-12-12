//! Format version 3 to 4 (2026-12-04, RL-12), as `upgrade-steps/from-3-to-4.ts`: an entry in
//! `layout.relationships` may carry `route`, a line shaped by hand. Every version 3 document is
//! a valid version 4 document, so the step only moves the version on.

use serde_json::Value;

use crate::file_format::UpgradeStep;

/// Format version 3 to 4: a relationship's layout may hold a line shaped by hand.
#[derive(Debug, Clone, Copy, Default)]
pub struct FromVersion3To4;

impl UpgradeStep for FromVersion3To4 {
    fn source_version(&self) -> u32 {
        3
    }

    fn summary(&self) -> &str {
        "A relationship's layout may hold a line shaped by hand (route)"
    }

    fn upgrade(&self, document: Value) -> Value {
        document
    }
}
