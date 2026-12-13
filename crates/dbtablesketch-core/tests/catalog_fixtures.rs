//! The shared catalogs (`packages/core-protocol/fixtures/catalog/`): for each of the five
//! dialects the Rust core must answer `catalog.get` with exactly the catalog the TypeScript core
//! gives, whose test (`ts-core/type-catalog/catalog-fixtures.test.ts`) writes and checks the same
//! files. The catalog written the way that test writes it (`JSON.stringify` with one space) must
//! also match the file byte for byte, so the field order is TypeScript's too.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use dbtablesketch_core::file_format::{javascript_number_text, write_compact_json};
use dbtablesketch_core::model::Dialect;
use dbtablesketch_core::type_catalog::type_catalog;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde::Serialize;
use serde_json::ser::{Formatter, PrettyFormatter};
use serde_json::{Serializer, Value, json};

/// `catalog.get` reads neither the clock nor random bytes.
struct UnusedEnvironment;

impl CoreEnvironment for UnusedEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        0
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn catalog_file_text(dialect_name: &str) -> String {
    let path: PathBuf = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/catalog")
        .join(format!("{dialect_name}.json"));
    fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

fn dialect_name(dialect: Dialect) -> String {
    json!(dialect).as_str().expect("a dialect name").to_owned()
}

/// A value as `JSON.stringify(value, null, 1)` writes it, with a final newline.
fn javascript_text_with_one_space(value: &impl Serialize) -> String {
    let mut bytes = Vec::new();
    let formatter = JavaScriptPrettyFormatter {
        pretty_formatter: PrettyFormatter::with_indent(b" "),
    };
    let mut serializer = Serializer::with_formatter(&mut bytes, formatter);
    value
        .serialize(&mut serializer)
        .expect("a catalog always serializes");
    bytes.push(b'\n');
    String::from_utf8(bytes).expect("serde_json writes UTF-8")
}

/// `serde_json`'s pretty printer, writing numbers as JavaScript does.
struct JavaScriptPrettyFormatter {
    pretty_formatter: PrettyFormatter<'static>,
}

impl Formatter for JavaScriptPrettyFormatter {
    fn write_f64<W: ?Sized + io::Write>(&mut self, writer: &mut W, value: f64) -> io::Result<()> {
        writer.write_all(javascript_number_text(value).as_bytes())
    }

    fn begin_array<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.begin_array(writer)
    }

    fn end_array<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.end_array(writer)
    }

    fn begin_array_value<W: ?Sized + io::Write>(
        &mut self,
        writer: &mut W,
        is_first: bool,
    ) -> io::Result<()> {
        self.pretty_formatter.begin_array_value(writer, is_first)
    }

    fn end_array_value<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.end_array_value(writer)
    }

    fn begin_object<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.begin_object(writer)
    }

    fn end_object<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.end_object(writer)
    }

    fn begin_object_key<W: ?Sized + io::Write>(
        &mut self,
        writer: &mut W,
        is_first: bool,
    ) -> io::Result<()> {
        self.pretty_formatter.begin_object_key(writer, is_first)
    }

    fn begin_object_value<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.begin_object_value(writer)
    }

    fn end_object_value<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.end_object_value(writer)
    }
}

/// The result of `catalog.get` for one dialect, sent through the core's messages.
fn catalog_answer(core: &mut Core, request_id: usize, dialect_name: &str) -> Value {
    let request = json!({
        "v": 1, "id": request_id, "type": "catalog.get",
        "payload": { "dialect": dialect_name },
    });
    let messages = core.handle_message(&request, &mut UnusedEnvironment);
    let response = messages.last().expect("a response to catalog.get");
    assert_eq!(response["ok"], json!(true), "{dialect_name}: {response}");
    response["result"].clone()
}

#[test]
fn catalog_get_gives_the_typescript_catalog_for_every_dialect() {
    let mut core = Core::new("0.0.0");
    for (index, dialect) in Dialect::ALL.into_iter().enumerate() {
        let dialect_name = dialect_name(dialect);
        let file_text = catalog_file_text(&dialect_name);
        let expected: Value = serde_json::from_str(&file_text).expect("a catalog file is JSON");
        let answer = catalog_answer(&mut core, index + 1, &dialect_name);
        // Read back from its compact text, so whole numbers compare as the parsed file's do.
        let answer_as_written: Value =
            serde_json::from_str(&write_compact_json(&answer)).expect("the answer reads back");
        assert_eq!(answer_as_written, expected, "{dialect_name}: the answer");
        let catalog_text = javascript_text_with_one_space(&type_catalog(dialect));
        assert!(
            catalog_text == file_text,
            "{dialect_name}: the text differs from the TypeScript core's\n--- rust\n{catalog_text}\n--- typescript\n{file_text}"
        );
    }
}
