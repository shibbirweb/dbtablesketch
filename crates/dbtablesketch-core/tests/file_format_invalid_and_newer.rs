//! Invalid diagram files are refused with the TypeScript reader's problem code and message, newer
//! ones open read-only or are refused where the TypeScript reader refuses them (CR-03.2), and
//! bytes read as in `packages/file-format/src/file-format.test.ts`, "reading bytes".

mod common;

use common::{fixture_bytes, fixture_names, fixture_text};
use dbtablesketch_core::file_format::{
    CURRENT_FORMAT_VERSION, FileProblemCode, read_document, write_document,
};
use serde_json::Value;

const INVALID_DOCUMENT: &str = "The diagram file is damaged or was changed by hand: it does not follow the DBTableSketch file format.";
const NOT_A_DIAGRAM: &str = "The file is JSON, but not a DBTableSketch diagram.";
const NO_VALID_VERSION: &str =
    "The diagram file has no valid format_version (a whole number of 0 or more).";

/// The outcome of the TypeScript reader for each invalid fixture (`expectedProblems` in
/// `file-format.test.ts`, messages from running `readDiagramFile` on each file).
const INVALID_FIXTURE_PROBLEMS: &[(&str, FileProblemCode, &str)] = &[
    (
        "column-type-name-and-enum.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
    (
        "dbml-text-not-text.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
    (
        "fractional-format-version.dbts.json",
        FileProblemCode::InvalidVersion,
        NO_VALID_VERSION,
    ),
    (
        "index-part-length-zero.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
    (
        "json-array.dbts.json",
        FileProblemCode::NotADiagram,
        NOT_A_DIAGRAM,
    ),
    (
        "layout-without-relationships.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
    (
        "missing-format-version.dbts.json",
        FileProblemCode::InvalidVersion,
        NO_VALID_VERSION,
    ),
    (
        "negative-format-version.dbts.json",
        FileProblemCode::InvalidVersion,
        NO_VALID_VERSION,
    ),
    (
        "not-json.dbts.json",
        FileProblemCode::NotJson,
        "The file is not valid JSON.",
    ),
    (
        "other-format.json",
        FileProblemCode::NotADiagram,
        NOT_A_DIAGRAM,
    ),
    (
        "relationship-kind-one-to-many.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
    (
        "table-color-not-hex.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
    (
        "table-without-name.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
    (
        "unknown-column-field.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
    (
        "updated-at-not-a-date.dbts.json",
        FileProblemCode::InvalidDocument,
        INVALID_DOCUMENT,
    ),
];

// AC: CR-03.1
// AC: CR-03.2
#[test]
fn every_invalid_fixture_is_refused_with_the_typescript_problem() {
    let listed_names: Vec<&str> = INVALID_FIXTURE_PROBLEMS
        .iter()
        .map(|(name, _, _)| *name)
        .collect();
    assert_eq!(fixture_names("invalid"), listed_names);
    for (name, code, message) in INVALID_FIXTURE_PROBLEMS {
        let problem = read_document(&fixture_bytes("invalid", name))
            .err()
            .unwrap_or_else(|| panic!("{name} is refused"));
        assert_eq!(problem.code, *code, "{name}: {problem}");
        assert_eq!(problem.message, *message, "{name}");
        if *code == FileProblemCode::InvalidDocument {
            assert!(!problem.details.is_empty(), "{name} says where");
        }
    }
}

/// The first detail the TypeScript reader gives for each invalid document fixture, which the
/// Rust reader gives as well.
// AC: CR-03.2
#[test]
fn invalid_documents_say_where_the_problem_is() {
    let expected_details = [
        (
            "dbml-text-not-text.dbts.json",
            "/dbml_text: must be string,null",
        ),
        (
            "unknown-column-field.dbts.json",
            "/schema/tables/0/columns/0: must NOT have additional properties (collation)",
        ),
        (
            "index-part-length-zero.dbts.json",
            "/schema/tables/0/indexes/0/parts/0/length: must be >= 1",
        ),
        (
            "layout-without-relationships.dbts.json",
            "/layout: must have required property 'relationships'",
        ),
        (
            "relationship-kind-one-to-many.dbts.json",
            "/schema/relationships/0/kind: must be equal to one of the allowed values",
        ),
        (
            "table-color-not-hex.dbts.json",
            "/schema/tables/0/color: must match pattern \"^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$\"",
        ),
        (
            "table-without-name.dbts.json",
            "/schema/tables/1: must have required property 'name'",
        ),
        (
            "updated-at-not-a-date.dbts.json",
            "/meta/updated_at: must match format \"date-time\"",
        ),
    ];
    for (name, detail) in expected_details {
        let problem = read_document(&fixture_bytes("invalid", name)).unwrap_err();
        assert!(
            problem.details.contains(&detail.to_owned()),
            "{name}: {:?}",
            problem.details
        );
    }
}

// AC: CR-03.2
#[test]
fn a_newer_document_opens_read_only_and_says_why() {
    let read_result = read_document(&fixture_bytes("newer", "blog-version-8.dbts.json"))
        .unwrap_or_else(|problem| panic!("blog-version-8 opens: {problem}"));
    assert!(read_result.is_read_only);
    assert_eq!(read_result.upgraded_from, None);
    assert_eq!(
        read_result.warnings,
        [
            "The diagram was saved by a newer version of DBTableSketch (file format version 8; this app reads up to version 7). It is open read-only: update DBTableSketch to edit it."
        ]
    );
    let table_names: Vec<&str> = read_result
        .diagram
        .schema
        .tables
        .iter()
        .map(|table| table.name.as_str())
        .collect();
    assert_eq!(table_names, ["users", "posts"]);
    // The diagram holds the parts version 7 knows: the blog, without the newer fields
    // (`partition`, `themes`), at the file's own version.
    assert_eq!(read_result.diagram.format_version, 8);
    assert_eq!(
        write_document(&read_result.diagram),
        fixture_text("valid", "blog.dbts.json").replacen(
            "\"format_version\": 7,",
            "\"format_version\": 8,",
            1
        )
    );
}

// AC: CR-03.2
#[test]
fn a_newer_document_whose_known_parts_changed_shape_is_refused_not_misread() {
    let problem =
        read_document(&fixture_bytes("newer", "tables-as-map-version-8.dbts.json")).unwrap_err();
    assert_eq!(problem.code, FileProblemCode::UnreadableNewerVersion);
    assert_eq!(
        problem.message,
        "The diagram was saved by a newer version of DBTableSketch (file format version 8; this app reads up to version 7) and cannot be shown. Update DBTableSketch to open it."
    );
    assert!(
        problem
            .details
            .contains(&"/schema/tables: must be array".to_owned()),
        "{:?}",
        problem.details
    );
}

// AC: CR-03.2
#[test]
fn every_newer_fixture_is_from_a_newer_version() {
    let names = fixture_names("newer");
    assert_eq!(
        names,
        [
            "blog-version-8.dbts.json",
            "tables-as-map-version-8.dbts.json"
        ]
    );
    for name in names {
        let document: Value = serde_json::from_str(&fixture_text("newer", &name)).unwrap();
        let version = document["format_version"].as_u64().unwrap();
        assert!(version > u64::from(CURRENT_FORMAT_VERSION), "{name}");
    }
}

// AC: CR-03.2
#[test]
fn utf8_bytes_read_with_or_without_a_byte_order_mark() {
    let text = fixture_text("valid", "empty.dbts.json");
    let mut bytes_with_mark = vec![0xef, 0xbb, 0xbf];
    bytes_with_mark.extend_from_slice(text.as_bytes());
    assert!(read_document(text.as_bytes()).is_ok());
    assert!(read_document(&bytes_with_mark).is_ok());
    assert!(read_document(format!("\u{feff}{text}").as_bytes()).is_ok());
}

// AC: CR-03.2
#[test]
fn bytes_that_are_not_utf8_are_refused() {
    let problem = read_document(&[0x7b, 0xff, 0xfe, 0x7d]).unwrap_err();
    assert_eq!(problem.code, FileProblemCode::NotJson);
    assert_eq!(
        problem.message,
        "The file is not text in UTF-8, so it is not a diagram file."
    );
}

// AC: CR-03.2
#[test]
fn whole_numbers_written_with_a_fraction_read_as_whole_numbers() {
    let text = fixture_text("valid", "blog.dbts.json")
        .replacen("\"format_version\": 7,", "\"format_version\": 7.0,", 1)
        .replace("\"array_dims\": 0", "\"array_dims\": 0.0");
    let read_result = read_document(text.as_bytes())
        .unwrap_or_else(|problem| panic!("whole numbers with a fraction read: {problem}"));
    assert_eq!(
        write_document(&read_result.diagram),
        fixture_text("valid", "blog.dbts.json")
    );
    let fractional_dimensions = fixture_text("valid", "blog.dbts.json").replacen(
        "\"array_dims\": 0",
        "\"array_dims\": 0.5",
        1,
    );
    let problem = read_document(fractional_dimensions.as_bytes()).unwrap_err();
    assert_eq!(problem.code, FileProblemCode::InvalidDocument);
}
