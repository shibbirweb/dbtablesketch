//! Format version 2 to 3 (2026-12-04, TB-14), as `upgrade-steps/from-2-to-3.ts`: every entry in
//! `layout.tables` has `locked`, true for a table locked in place. Tables saved before could not
//! be locked, so the step adds `locked: false` to each entry.

use serde_json::Value;

use crate::file_format::UpgradeStep;

/// Format version 2 to 3: a table's layout says whether it is locked in place.
#[derive(Debug, Clone, Copy, Default)]
pub struct FromVersion2To3;

impl UpgradeStep for FromVersion2To3 {
    fn source_version(&self) -> u32 {
        2
    }

    fn summary(&self) -> &str {
        "A table's layout says whether it is locked in place (locked)"
    }

    fn upgrade(&self, mut document: Value) -> Value {
        let table_layouts = document
            .get_mut("layout")
            .and_then(|layout| layout.get_mut("tables"))
            .and_then(Value::as_object_mut);
        if let Some(table_layouts) = table_layouts {
            for table_layout in table_layouts.values_mut() {
                if let Some(table_layout) = table_layout.as_object_mut() {
                    table_layout.entry("locked").or_insert(Value::Bool(false));
                }
            }
        }
        document
    }
}
