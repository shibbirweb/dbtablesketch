use super::dbml_text::dbml_expression;
use super::*;
use crate::model::SchemaSection;

/// A schema that reaches every branch of the writer the export fixtures do not: schemas with
/// quoted names, multi-line and escaped strings, every default kind, number defaults with
/// exponents, quoted types, an enum named like one in the table's schema, checks with and without
/// names, records, index and relationship options, unknown column ids, a relationship to a missing
/// table, an empty group and notes without names.
fn every_branch_schema() -> SchemaSection {
    serde_json::from_str(include_str!("every-branch-schema.json")).expect("a schema")
}

#[test]
fn writes_every_branch_as_the_typescript_core_does() {
    // The expected text is `writeDbml` of the same schema in the TypeScript core.
    assert_eq!(
        write_dbml(&every_branch_schema()),
        include_str!("every-branch-schema.dbml")
    );
}

#[test]
fn writes_nothing_for_an_empty_schema() {
    let empty_schema = SchemaSection {
        schemas: vec![],
        enums: vec![],
        tables: vec![],
        relationships: vec![],
        groups: vec![],
        notes: vec![],
    };
    assert_eq!(write_dbml(&empty_schema), "");
}

#[test]
fn quotes_names_that_are_not_plain() {
    assert_eq!(dbml_name("user_id2"), "user_id2");
    assert_eq!(dbml_name("_private"), "_private");
    assert_eq!(dbml_name("2fa"), "\"2fa\"");
    assert_eq!(dbml_name(""), "\"\"");
    assert_eq!(dbml_name("café"), "\"café\"");
    assert_eq!(
        dbml_name("say \"hi\" \\ now"),
        "\"say \\\"hi\\\" \\\\ now\""
    );
}

#[test]
fn writes_strings_in_single_or_triple_quotes() {
    assert_eq!(dbml_string("plain"), "'plain'");
    assert_eq!(dbml_string("it's \\ here"), "'it\\'s \\\\ here'");
    assert_eq!(
        dbml_string("one\nit's '''two'''"),
        "'''one\nit's \\'\\''two\\'\\'\\''''"
    );
}

// AC: CM-03.3
#[test]
fn escapes_what_a_reader_would_take_off() {
    // The cases of `write-dbml.test.ts`.
    let cases = [
        ("\ta\r\0\u{7}\u{9f}", "'\ta\\r\\0\\u0007\\u009f'"),
        ("a\nb'", "'''a\nb\\''''"),
        ("\none\n", "'''\\none\\n'''"),
        ("\n", "'''\\n'''"),
        ("\n\n", "'''\\n\\n'''"),
        ("one\n  ", "'''one\\n  '''"),
        (
            "  one\n    two\n\n  three",
            "'''\\u0020 one\n    two\n\n  three'''",
        ),
        ("\tone\n\ttwo", "'''\\tone\n\ttwo'''"),
        ("\n one\n two", "'''\\n one\n two'''"),
        ("  one\ntwo", "'''  one\ntwo'''"),
    ];
    for (text, written) in cases {
        assert_eq!(dbml_string(text), written);
    }
    assert_eq!(dbml_name("say \"hi\"\n\\"), "\"say \\\"hi\\\"\\n\\\\\"");
}

// AC: CM-03.3
#[test]
fn an_expression_ends_at_its_own_backtick() {
    let cases = [
        ("now()", "`now()`"),
        ("`a` > 0", "`\\`a\\` > 0`"),
        ("a \\", "`a \\ `"),
        ("a \\\\", "`a \\\\`"),
        ("a \\` b", "`a \\ \\` b`"),
        ("'\\n'", "`'\\n'`"),
    ];
    for (expression, written) in cases {
        assert_eq!(dbml_expression(expression), written);
    }
}
