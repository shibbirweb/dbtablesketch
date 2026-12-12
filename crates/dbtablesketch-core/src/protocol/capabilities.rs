//! What the core reports in `hello` (`09-core-interface.md`, Session requests): every supported
//! request by its name, `op:<name>` per supported operation, and `open:<format>`,
//! `serialize:<format>`, `import:<format>` and `export:<format>` per format. The conformance suite skips a check unless every capability
//! it needs is listed, so the list holds only what the core really implements.

use crate::core::supported_request_types;
use crate::export::EXPORTERS;
use crate::operations::OPERATIONS;

/// The formats `open` reads: our own, and with the `import` feature the formats it reads through
/// the importer registry (`openFormats`). DBML and Rails join with their importers.
pub fn open_formats() -> Vec<&'static str> {
    let own_format = std::iter::once("dbtablesketch");
    #[cfg(feature = "import")]
    let formats = own_format
        .chain(crate::import::IMPORTED_OPEN_FORMATS)
        .collect();
    #[cfg(not(feature = "import"))]
    let formats = own_format.collect();
    formats
}

/// The formats `serialize` writes.
pub const SERIALIZE_FORMATS: [&str; 1] = ["dbtablesketch"];

/// `import:<format>` per reported importer; none without the `import` feature.
fn import_formats() -> Vec<String> {
    #[cfg(feature = "import")]
    let formats = crate::import::IMPORTERS
        .iter()
        .filter(|importer| importer.is_reported())
        .map(|importer| format!("import:{}", importer.format()))
        .collect();
    #[cfg(not(feature = "import"))]
    let formats = Vec::new();
    formats
}

/// `export:<format>` per exporter, in registry order.
fn export_formats() -> Vec<String> {
    EXPORTERS
        .iter()
        .map(|exporter| format!("export:{}", exporter.format()))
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
        .chain(export_formats())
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
            #[cfg(feature = "import")]
            "import.parse",
            #[cfg(feature = "import")]
            "import:dbtablesketch",
            #[cfg(feature = "import")]
            "open:sql",
        ] {
            assert!(
                capabilities.iter().any(|capability| capability == expected),
                "{expected} is missing"
            );
        }
    }
}

#[cfg(all(test, not(feature = "import")))]
mod without_import_tests {
    use super::*;

    #[test]
    fn reports_no_import_capability_without_the_import_feature() {
        assert!(
            core_capabilities()
                .iter()
                .all(|capability| !capability.starts_with("import"))
        );
        assert_eq!(open_formats(), ["dbtablesketch"]);
    }
}
