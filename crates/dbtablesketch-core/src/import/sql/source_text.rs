//! The input text as written, for the parts of an import the reader keeps word for word:
//! default and check expressions, computed columns and the summary of a skipped statement
//! (`textOf` and `statementSummary` in the TypeScript importer). sqlparser's token spans give
//! lines and columns (columns count characters from 1); this turns them into byte offsets.

use sqlparser::tokenizer::{Location, TokenWithSpan};

/// A skipped statement's summary is cut to this many UTF-16 code units, as TypeScript counts a
/// string's length.
const SUMMARY_LENGTH: usize = 100;

/// The byte offset each line of the text starts at; line 1 is at index 0.
pub fn line_starts_of(text: &str) -> Vec<usize> {
    std::iter::once(0)
        .chain(
            text.bytes()
                .enumerate()
                .filter(|(_, byte)| *byte == b'\n')
                .map(|(offset, _)| offset + 1),
        )
        .collect()
}

/// The input text and where each of its lines starts ([`line_starts_of`], found once per
/// import).
#[derive(Debug, Clone, Copy)]
pub struct SourceText<'text> {
    text: &'text str,
    line_starts: &'text [usize],
}

impl<'text> SourceText<'text> {
    /// The text with its line starts.
    pub fn new(text: &'text str, line_starts: &'text [usize]) -> Self {
        Self { text, line_starts }
    }

    /// The byte offset of a location (line and character column, both from 1).
    pub fn offset_of(&self, location: Location) -> usize {
        let line_index = usize::try_from(location.line.saturating_sub(1)).unwrap_or(usize::MAX);
        let Some(&line_start) = self.line_starts.get(line_index) else {
            return self.text.len();
        };
        let characters_before = usize::try_from(location.column.saturating_sub(1)).unwrap_or(0);
        let line_text = &self.text[line_start..];
        line_text
            .char_indices()
            .nth(characters_before)
            .map_or(self.text.len(), |(offset, _)| line_start + offset)
    }

    /// The text from the first token's start to the last token's end, trimmed.
    pub fn text_between(&self, first: &TokenWithSpan, last: &TokenWithSpan) -> &'text str {
        let start = self.offset_of(first.span.start);
        let end = self.offset_of(last.span.end).max(start);
        self.text[start..end].trim()
    }

    /// The text the tokens cover, as written (`textOf`); empty without tokens.
    pub fn text_of(&self, tokens: &[TokenWithSpan]) -> &'text str {
        match (tokens.first(), tokens.last()) {
            (Some(first), Some(last)) => self.text_between(first, last),
            _ => "",
        }
    }

    /// How a skipped statement is listed (`statementSummary`): its text on one line, without
    /// the markers of MySQL versioned comments, at most 100 characters.
    pub fn statement_summary(&self, tokens: &[TokenWithSpan]) -> String {
        statement_summary_of(self.text_of(tokens))
    }
}

/// The summary rule on a statement's text: `/*!digits`, `/*M!digits` and `*/` become spaces,
/// runs of whitespace one space, then the text is trimmed and cut to 97 code units and `...`
/// when longer than 100.
pub fn statement_summary_of(text: &str) -> String {
    let mut summary = String::new();
    let mut summary_length = 0;
    let mut is_after_space = true;
    let mut remaining = text;
    while let Some(character) = remaining.chars().next() {
        let marker_length = versioned_comment_marker_length(remaining);
        let (is_space, consumed) = if marker_length > 0 {
            (true, marker_length)
        } else {
            (is_javascript_space(character), character.len_utf8())
        };
        remaining = &remaining[consumed..];
        if is_space {
            is_after_space = true;
            continue;
        }
        if is_after_space && !summary.is_empty() {
            summary.push(' ');
            summary_length += 1;
        }
        is_after_space = false;
        summary.push(character);
        summary_length += character.len_utf16();
        if summary_length > SUMMARY_LENGTH {
            break;
        }
    }
    if summary_length <= SUMMARY_LENGTH {
        return summary;
    }
    let mut shortened = String::new();
    let mut shortened_length = 0;
    for character in summary.chars() {
        if shortened_length + character.len_utf16() > SUMMARY_LENGTH - 3 {
            break;
        }
        shortened.push(character);
        shortened_length += character.len_utf16();
    }
    shortened.push_str("...");
    shortened
}

/// The length of `/*!digits`, `/*M!digits` or `*/` at the start of the text, or 0.
fn versioned_comment_marker_length(text: &str) -> usize {
    if text.starts_with("*/") {
        return 2;
    }
    let opening_length = if text.starts_with("/*!") {
        3
    } else if text.starts_with("/*M!") {
        4
    } else {
        return 0;
    };
    opening_length
        + text[opening_length..]
            .bytes()
            .take_while(u8::is_ascii_digit)
            .count()
}

/// Whether JavaScript's `\s` matches the character.
pub fn is_javascript_space(character: char) -> bool {
    character.is_whitespace() || character == '\u{feff}'
}
