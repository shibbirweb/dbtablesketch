//! Writes diagram files with the bytes `writeDiagramFile` in `packages/file-format/src/write.ts`
//! gives: 2-space indentation, the schema's key order, numbers as JavaScript writes them and a
//! final newline.

use std::io;

use serde::Serialize;
use serde_json::Serializer;
use serde_json::ser::{Formatter, PrettyFormatter};

use crate::model::Diagram;

/// The text of a `.dbts.json` file for a diagram: the bytes `writeDiagramFile` in
/// `packages/file-format/src/write.ts` gives for the same diagram.
pub fn write_document(diagram: &Diagram) -> String {
    let mut bytes = Vec::new();
    let mut serializer = Serializer::with_formatter(&mut bytes, FileFormatter::default());
    diagram
        .serialize(&mut serializer)
        .expect("a diagram always serializes: every map key is a string and every value is JSON");
    bytes.push(b'\n');
    String::from_utf8(bytes).expect("serde_json writes UTF-8")
}

/// The text of a number as JavaScript's `JSON.stringify` and `String(number)` write it: whole
/// numbers without a fraction (`40`, not `40.0`), and exponents from `1e21` up and below `1e-6`,
/// with a sign (`1e+21`, `1e-7`).
pub fn javascript_number_text(number: f64) -> String {
    if number == 0.0 {
        // Also -0, which JavaScript writes as 0.
        return "0".to_owned();
    }
    let magnitude = number.abs();
    if (1e-6..1e21).contains(&magnitude) {
        return number.to_string();
    }
    let exponent_text = format!("{number:e}");
    match exponent_text.split_once('e') {
        Some((digits, exponent)) if !exponent.starts_with('-') => format!("{digits}e+{exponent}"),
        _ => exponent_text,
    }
}

/// A value as JavaScript's `JSON.stringify(value)` writes it: compact, with numbers as JavaScript
/// writes them. Object keys keep the order the value serializes them in.
pub fn write_compact_json<Value: Serialize + ?Sized>(value: &Value) -> String {
    let mut bytes = Vec::new();
    let mut serializer = Serializer::with_formatter(&mut bytes, CompactJavaScriptFormatter);
    value
        .serialize(&mut serializer)
        .expect("the value always serializes: every map key is a string and every value is JSON");
    String::from_utf8(bytes).expect("serde_json writes UTF-8")
}

/// `serde_json`'s compact writer, writing numbers as JavaScript does.
struct CompactJavaScriptFormatter;

impl Formatter for CompactJavaScriptFormatter {
    fn write_f64<W: ?Sized + io::Write>(&mut self, writer: &mut W, value: f64) -> io::Result<()> {
        writer.write_all(javascript_number_text(value).as_bytes())
    }
}

/// `serde_json`'s pretty printer with two spaces, writing numbers as JavaScript does.
#[derive(Default)]
struct FileFormatter {
    pretty_formatter: PrettyFormatter<'static>,
}

impl Formatter for FileFormatter {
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

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{javascript_number_text, write_compact_json};

    #[test]
    fn compact_json_is_written_as_json_stringify_writes_it() {
        let value = json!({ "name": "users", "x": 40.0, "sizes": [0.5, 1e21], "note": null });
        assert_eq!(
            write_compact_json(&value),
            r#"{"name":"users","note":null,"sizes":[0.5,1e+21],"x":40}"#
        );
    }

    #[test]
    fn numbers_are_written_as_javascript_writes_them() {
        let cases = [
            (40.0, "40"),
            (-320.5, "-320.5"),
            (80.25, "80.25"),
            (0.1, "0.1"),
            (-0.0, "0"),
            (0.000001, "0.000001"),
            (1e-7, "1e-7"),
            (1.5e-7, "1.5e-7"),
            (1e20, "100000000000000000000"),
            (1e21, "1e+21"),
            (-2.5e22, "-2.5e+22"),
        ];
        for (number, expected_text) in cases {
            assert_eq!(javascript_number_text(number), expected_text, "{number}");
        }
    }
}
