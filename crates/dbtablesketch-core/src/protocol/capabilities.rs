//! What the core reports in `hello` (`09-core-interface.md`, Session requests): every supported
//! request by its name, `op:<name>` per supported operation, and `open:<format>`,
//! `serialize:<format>`, `import:<format>` and `export:<format>` per format. The conformance suite
//! skips a check unless every capability it needs is listed, so the list holds only what the core
//! really implements, or answers with another module (`import.wasm`, `dbml.wasm`, `export.wasm`).

use crate::core::supported_request_types;
use crate::export::EXPORT_FORMATS;
use crate::operations::OPERATIONS;

/// The formats `open` reads: our own, and the formats it reads through the importer registry
/// (`openFormats`). A core without the parsers lists them too, since its import jobs take the parse
/// from the module that has them.
pub fn open_formats() -> Vec<&'static str> {
    std::iter::once("dbtablesketch")
        .chain(crate::import::IMPORTED_OPEN_FORMATS)
        .collect()
}

/// The formats `serialize` writes.
pub const SERIALIZE_FORMATS: [&str; 1] = ["dbtablesketch"];

/// `import:<format>` per reported importer. The registry's names and detection are always built,
/// so a core without the parsers (`core.wasm`) lists the same formats.
fn import_formats() -> Vec<String> {
    crate::import::IMPORTERS
        .iter()
        .filter(|importer| importer.is_reported())
        .map(|importer| format!("import:{}", importer.format()))
        .collect()
}

/// The capabilities, in the TypeScript core's order: requests, operations, then formats.
pub fn core_capabilities() -> Vec<String> {
    let requests = supported_request_types().map(str::to_string);
    let operations = OPERATIONS
        .iter()
        .map(|operation| format!("op:{}", operation.name()));
    let open_formats = open_formats()
        .into_iter()
        .map(|format| format!("open:{format}"));
    let serialize_formats = SERIALIZE_FORMATS
        .iter()
        .map(|format| format!("serialize:{format}"));
    requests
        .chain(operations)
        .chain(open_formats)
        .chain(serialize_formats)
        .chain(import_formats())
        .chain(
            EXPORT_FORMATS
                .iter()
                .map(|format| format!("export:{format}")),
        )
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::operations::OPERATION_TYPES;
    use crate::protocol::REQUEST_TYPES;

    #[test]
    fn every_capability_is_a_known_request_or_a_format() {
        for capability in core_capabilities() {
            let is_format = ["open:", "serialize:", "import:", "export:"]
                .iter()
                .any(|prefix| capability.starts_with(prefix));
            let is_operation = capability
                .strip_prefix("op:")
                .is_some_and(|name| OPERATION_TYPES.contains(&name));
            assert!(
                is_format || is_operation || REQUEST_TYPES.contains(&capability.as_str()),
                "{capability} is not a request, an operation or a format"
            );
        }
    }

    #[test]
    fn reports_the_session_requests_and_our_format() {
        let capabilities = core_capabilities();
        for expected in [
            "hello",
            "new",
            "open",
            "close",
            "serialize",
            "stats",
            "diagram.summary",
            "cancel",
            "apply",
            "undo",
            "redo",
            "validate",
            "op:table.add",
            "op:column.move",
            "open:dbtablesketch",
            "serialize:dbtablesketch",
            "export",
            "export:json",
            "import.parse",
            "import:dbtablesketch",
            "import:sql",
            "import:rails",
            "import:dbml",
            "open:sql",
            "open:rails",
            "open:dbml",
        ] {
            assert!(
                capabilities.iter().any(|capability| capability == expected),
                "{expected} is missing"
            );
        }
    }
}
