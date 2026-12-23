//! The importer of a DBML text (IM-09). The reader is `crate::dbml`: a syntax tree, the model's
//! schema made of it, and what to tell about the text; `dbml_parse` makes an import of that.
//!
//! Detection needs no reader and is always built, so a core without the `dbml-import` feature
//! still recognizes the text.

use super::Importer;
#[cfg(feature = "dbml-import")]
use super::dbml_parse::start_dbml_parse;
#[cfg(feature = "dbml-import")]
use super::{ImportInput, ImportParse};

/// The importer of DBML, format `dbml`.
#[derive(Debug, Clone, Copy)]
pub struct DbmlImporter;

/// How many words the name of a block can have: `users as U`.
const LONGEST_NAME_WORDS: usize = 3;

/// The length of the string or comment `text` starts with, up to the end of the text when it is
/// not closed; `None` when it starts with neither. SQL's `--` counts too, since an apostrophe in
/// such a comment would look like the start of a string.
fn string_or_comment_length(text: &str) -> Option<usize> {
    if text.starts_with("//") || text.starts_with("--") {
        return Some(text.find('\n').unwrap_or(text.len()));
    }
    if let Some(comment) = text.strip_prefix("/*") {
        return Some(comment.find("*/").map_or(text.len(), |end| end + 4));
    }
    let quote = ["'''", "'", "\"", "`"]
        .into_iter()
        .find(|quote| text.starts_with(quote))?;
    let mut position = quote.len();
    while position < text.len() {
        if text.as_bytes()[position] == b'\\' {
            position += 2;
        } else if text.as_bytes()[position..].starts_with(quote.as_bytes()) {
            return Some(position + quote.len());
        } else {
            position += 1;
        }
    }
    Some(text.len())
}

/// Whether `text` starts with the first line of a DBML block: `Table`, `Enum`, `TableGroup`,
/// `Note`, `Project` or `Ref`, a name and `{`, or `:` for a `Ref`.
fn starts_with_a_block(text: &str) -> bool {
    let keyword_length = text
        .find(|character: char| !character.is_ascii_alphabetic())
        .unwrap_or(text.len());
    let (keyword, header) = text.split_at(keyword_length);
    let is_keyword = |name: &str| keyword.eq_ignore_ascii_case(name);
    let is_relationship = is_keyword("Ref");
    let needs_name = !is_relationship && !is_keyword("Project");
    if needs_name
        && !["Table", "Enum", "TableGroup", "Note"]
            .into_iter()
            .any(is_keyword)
    {
        return false;
    }
    let bytes = header.as_bytes();
    let mut position = 0;
    let mut word_count = 0;
    let mut is_in_word = false;
    let mut is_in_settings = false;
    while let Some(byte) = bytes.get(position) {
        // Only at a character's first byte, where the text can be cut.
        let skipped = match byte {
            b'\'' | b'"' | b'`' | b'/' | b'-' => string_or_comment_length(&header[position..]),
            _ => None,
        };
        if is_in_settings {
            is_in_settings = *byte != b']';
        } else {
            match byte {
                b'{' => return word_count > 0 || !needs_name,
                b':' => return is_relationship,
                b'(' | b')' | b'}' | b';' | b',' | b'=' => return false,
                b'[' => is_in_settings = true,
                byte if byte.is_ascii_whitespace() => is_in_word = false,
                b'/' if skipped.is_some() => is_in_word = false,
                _ if position == 0 && skipped.is_none() => return false,
                _ if !is_in_word => {
                    is_in_word = true;
                    word_count += 1;
                }
                _ => {}
            }
            if word_count > LONGEST_NAME_WORDS {
                return false;
            }
        }
        position += skipped.unwrap_or(1);
    }
    false
}

/// The text after its front matter, the lines between two `---` at its start, which are free text.
fn without_front_matter(text: &str) -> &str {
    let after_front_matter = || {
        let (opening, rest) = text.split_once('\n')?;
        if opening.trim_end() != "---" {
            return None;
        }
        let mut length = 0;
        for line in rest.split_inclusive('\n') {
            length += line.len();
            if line.trim_end() == "---" {
                return Some(&rest[length..]);
            }
        }
        None
    };
    after_front_matter().unwrap_or(text)
}

/// Whether a line of the text, outside comments and strings, starts a DBML block.
fn looks_like_dbml(text: &str) -> bool {
    let text = without_front_matter(text);
    let bytes = text.as_bytes();
    let mut position = 0;
    let mut is_at_line_start = true;
    while let Some(byte) = bytes.get(position) {
        match byte {
            b'\n' => is_at_line_start = true,
            // A comment of MySQL, which can hold an apostrophe.
            b'#' if is_at_line_start => {
                position += text[position..].find('\n').unwrap_or(text.len() - position);
                continue;
            }
            b'\'' | b'"' | b'`' | b'/' | b'-' => {
                if let Some(length) = string_or_comment_length(&text[position..]) {
                    is_at_line_start &= matches!(byte, b'/' | b'-');
                    position += length;
                    continue;
                }
                is_at_line_start = false;
            }
            byte if byte.is_ascii_whitespace() => {}
            _ => {
                if is_at_line_start && byte.is_ascii() && starts_with_a_block(&text[position..]) {
                    return true;
                }
                is_at_line_start = false;
            }
        }
        position += 1;
    }
    false
}

impl Importer for DbmlImporter {
    fn format(&self) -> &'static str {
        "dbml"
    }

    fn detects(&self, text: &str) -> bool {
        looks_like_dbml(text)
    }

    #[cfg(feature = "dbml-import")]
    fn start(&self, input: ImportInput) -> Option<Box<dyn ImportParse>> {
        Some(start_dbml_parse(input))
    }
}
