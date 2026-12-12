//! Format version 1 to 2 (2026-12-02, RL-04.2), as `upgrade-steps/from-1-to-2.ts`: an entry in
//! `layout.relationships` may carry `flow_reversed`, and its `bend` became optional. Every
//! version 1 document is a valid version 2 document, so the step only moves the version on.

use serde_json::Value;

use crate::file_format::UpgradeStep;

/// Format version 1 to 2: a relationship's layout may reverse its line's flow.
#[derive(Debug, Clone, Copy, Default)]
pub struct FromVersion1To2;

impl UpgradeStep for FromVersion1To2 {
    fn source_version(&self) -> u32 {
        1
    }

    fn summary(&self) -> &str {
        "A relationship's layout may reverse its line's flow (flow_reversed); bend is optional"
    }

    fn upgrade(&self, document: Value) -> Value {
        document
    }
}
