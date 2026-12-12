// Copied from spikes/sqlparser-coverage/src/statement_splitter.rs on origin/spike/sqlparser-coverage (spike #306, commit 88494fc), unchanged.
//! Cuts a dump into statements so each one is parsed alone and one failure does not hide the
//! rest. It follows the TypeScript importer's `splitStatements`: MySQL `DELIMITER` lines change
//! the statement end, psql meta commands (`\restrict key`) are lines of their own, and the rest is
//! cut at each `;` token from sqlparser's own tokenizer (so strings, quoted names, dollar quotes
//! and `COPY ... FROM stdin` data are understood the way the parser will read them).

use sqlparser::dialect::Dialect;
use sqlparser::tokenizer::{Token, Tokenizer};

/// The kind given to a psql meta command line.
pub const PSQL_META_COMMAND: &str = "PSQL META COMMAND";

pub struct SourceStatement {
    /// The statement's first line in the dump, counted from 1.
    pub first_line: usize,
    /// The statement without its delimiter and without the comments before it.
    pub text: String,
    pub kind: String,
}

/// A place where sqlparser's tokenizer failed, so the splitter cut that part at `;` + line end.
pub struct TokenizerFailure {
    pub first_line: usize,
    pub error: String,
}

#[derive(Default)]
pub struct SplitOutcome {
    pub statements: Vec<SourceStatement>,
    pub tokenizer_failures: Vec<TokenizerFailure>,
}

pub fn split_statements(text: &str, dialect: &dyn Dialect, is_mysql: bool) -> SplitOutcome {
    let mut splitter = StatementSplitter {
        dialect,
        is_mysql,
        outcome: SplitOutcome::default(),
        line_cursor: LineCursor::default(),
    };
    let mut delimiter = String::from(";");
    let mut segment_start = 0;
    let mut segment_first_line = 1;
    let mut is_inside_copy_data = false;
    let mut line_start = 0;
    for (line_index, line) in text.split_inclusive('\n').enumerate() {
        let line_number = line_index + 1;
        let line_end = line_start + line.len();
        let trimmed_line = line.trim();
        if is_mysql {
            if let Some(new_delimiter) = delimiter_line(line) {
                splitter.cut_segment(
                    &text[segment_start..line_start],
                    segment_first_line,
                    &delimiter,
                );
                delimiter = new_delimiter;
                segment_start = line_end;
                segment_first_line = line_number + 1;
            }
        } else if is_inside_copy_data {
            if trimmed_line == "\\." {
                is_inside_copy_data = false;
            }
        } else if is_copy_from_stdin(trimmed_line) {
            is_inside_copy_data = true;
        } else if is_psql_meta_command(line) {
            splitter.cut_segment(
                &text[segment_start..line_start],
                segment_first_line,
                &delimiter,
            );
            splitter.outcome.statements.push(SourceStatement {
                first_line: line_number,
                text: trimmed_line.to_string(),
                kind: PSQL_META_COMMAND.to_string(),
            });
            segment_start = line_end;
            segment_first_line = line_number + 1;
        }
        line_start = line_end;
    }
    splitter.cut_segment(&text[segment_start..], segment_first_line, &delimiter);
    splitter.outcome
}

/// The new delimiter of a MySQL client `DELIMITER <x>` line.
fn delimiter_line(line: &str) -> Option<String> {
    let mut words = line.split_whitespace();
    let first_word = words.next()?;
    if !first_word.eq_ignore_ascii_case("DELIMITER") {
        return None;
    }
    words.next().map(str::to_string)
}

fn is_copy_from_stdin(trimmed_line: &str) -> bool {
    let upper_line = trimmed_line.to_ascii_uppercase();
    upper_line.starts_with("COPY ") && upper_line.ends_with("FROM STDIN;")
}

/// A psql meta command such as `\restrict key` or `\connect db`; `\N` and `\.` are COPY data.
fn is_psql_meta_command(line: &str) -> bool {
    let mut characters = line.chars();
    characters.next() == Some('\\') && characters.next().is_some_and(|c| c.is_ascii_lowercase())
}

struct StatementSplitter<'a> {
    dialect: &'a dyn Dialect,
    is_mysql: bool,
    outcome: SplitOutcome,
    line_cursor: LineCursor,
}

/// How many line breaks a segment holds before `offset`, kept as the statements go forward so
/// each statement's first line costs only the text since the last one (part 3: counting from the
/// segment's start for every statement made splitting a 1 MiB dump quadratic).
#[derive(Default)]
struct LineCursor {
    offset: usize,
    line_breaks: usize,
}

impl LineCursor {
    fn line_breaks_before(&mut self, segment: &str, offset: usize) -> usize {
        if offset < self.offset {
            *self = LineCursor::default();
        }
        self.line_breaks += segment[self.offset..offset].matches('\n').count();
        self.offset = offset;
        self.line_breaks
    }
}

impl StatementSplitter<'_> {
    /// Cuts one part of the dump that has a single delimiter.
    fn cut_segment(&mut self, segment: &str, first_line: usize, delimiter: &str) {
        self.line_cursor = LineCursor::default();
        if segment.trim().is_empty() {
            return;
        }
        if delimiter != ";" {
            self.cut_at_line_end(segment, first_line, delimiter);
            return;
        }
        match Tokenizer::new(self.dialect, segment).tokenize_with_location() {
            Ok(tokens) => {
                let line_starts = line_start_offsets(segment);
                let mut statement_start = 0;
                let mut has_content = false;
                let mut has_copy_data = false;
                for token in tokens {
                    match token.token {
                        // The tokenizer gives a `COPY ... FROM stdin` payload before its `;`.
                        Token::CopyData { .. } => {
                            has_copy_data = true;
                            has_content = true;
                        }
                        Token::SemiColon => {
                            let semicolon = byte_offset(
                                segment,
                                &line_starts,
                                token.span.start.line,
                                token.span.start.column,
                            );
                            // A COPY statement keeps its `;` and its data up to the `\.` line, so
                            // the parser reads it the way it reads the whole file.
                            let end = if has_copy_data {
                                copy_data_end(segment, semicolon)
                            } else {
                                semicolon
                            };
                            if has_content {
                                self.push(segment, statement_start, end, first_line);
                            }
                            statement_start = if has_copy_data { end } else { end + 1 };
                            has_content = false;
                            has_copy_data = false;
                        }
                        Token::Whitespace(_) | Token::EOF => {}
                        _ => has_content = true,
                    }
                }
                if has_content {
                    self.push(segment, statement_start, segment.len(), first_line);
                }
            }
            Err(error) => {
                self.outcome.tokenizer_failures.push(TokenizerFailure {
                    first_line: first_line + error.location.line.saturating_sub(1) as usize,
                    error: error.message.clone(),
                });
                self.cut_at_line_end(segment, first_line, ";");
            }
        }
    }

    /// Cuts where a line ends with the delimiter, the way the MySQL client reads a
    /// `DELIMITER` block; also the fallback when the tokenizer fails.
    fn cut_at_line_end(&mut self, segment: &str, first_line: usize, delimiter: &str) {
        self.line_cursor = LineCursor::default();
        let mut statement_start = 0;
        let mut line_start = 0;
        for line in segment.split_inclusive('\n') {
            let line_end = line_start + line.len();
            let trimmed_line = line.trim_end();
            if trimmed_line.ends_with(delimiter) {
                let end = line_start + trimmed_line.len() - delimiter.len();
                self.push(segment, statement_start, end, first_line);
                statement_start = line_end;
            }
            line_start = line_end;
        }
        self.push(segment, statement_start, segment.len(), first_line);
    }

    fn push(&mut self, segment: &str, start: usize, end: usize, segment_first_line: usize) {
        let content_start = start + leading_comment_length(&segment[start..end], self.is_mysql);
        let text = segment[content_start..end].trim_end();
        if text.is_empty() {
            return;
        }
        let first_line =
            segment_first_line + self.line_cursor.line_breaks_before(segment, content_start);
        self.outcome.statements.push(SourceStatement {
            first_line,
            text: text.to_string(),
            kind: statement_kind(text),
        });
    }
}

/// How many bytes of whitespace and comments (not MySQL conditional comments) open the text.
fn leading_comment_length(text: &str, is_mysql: bool) -> usize {
    let mut rest = text;
    loop {
        rest = rest.trim_start();
        if rest.starts_with("--") || (is_mysql && rest.starts_with('#')) {
            rest = rest.find('\n').map_or("", |newline| &rest[newline + 1..]);
        } else if rest.starts_with("/*") && !rest.starts_with("/*!") {
            rest = rest
                .find("*/")
                .map_or("", |comment_end| &rest[comment_end + 2..]);
        } else {
            return text.len() - rest.len();
        }
    }
}

/// The byte offset just after the `\.` line that ends COPY data, or the text's end.
fn copy_data_end(text: &str, semicolon: usize) -> usize {
    let mut line_start = semicolon;
    for line in text[semicolon..].split_inclusive('\n') {
        line_start += line.len();
        if line.trim() == "\\." {
            return line_start;
        }
    }
    text.len()
}

fn line_start_offsets(text: &str) -> Vec<usize> {
    std::iter::once(0)
        .chain(text.match_indices('\n').map(|(offset, _)| offset + 1))
        .collect()
}

/// The byte offset of a tokenizer location (line and column count characters from 1).
fn byte_offset(text: &str, line_starts: &[usize], line: u64, column: u64) -> usize {
    let line_start = line_starts[line as usize - 1];
    text[line_start..]
        .char_indices()
        .nth(column as usize - 1)
        .map_or(text.len(), |(offset, _)| line_start + offset)
}

/// The statement's first keywords (`CREATE TABLE`, `ALTER TABLE`, `SET`). A statement that opens
/// with a MySQL conditional comment (`/*!40101 SET ... */`) is `CONDITIONAL COMMENT` followed by
/// the kind of the statement inside it.
pub fn statement_kind(text: &str) -> String {
    if text.starts_with("/*!") {
        let without_markers = remove_conditional_comment_markers(text);
        return format!(
            "CONDITIONAL COMMENT {}",
            plain_statement_kind(&without_markers)
        );
    }
    plain_statement_kind(text)
}

fn remove_conditional_comment_markers(text: &str) -> String {
    let mut result = String::with_capacity(text.len());
    let mut rest = text;
    while !rest.is_empty() {
        if let Some(after_marker) = rest.strip_prefix("/*!") {
            rest = after_marker.trim_start_matches(|c: char| c.is_ascii_digit());
            result.push(' ');
        } else if let Some(after_marker) = rest.strip_prefix("*/") {
            rest = after_marker;
            result.push(' ');
        } else {
            let character = rest.chars().next().expect("rest is not empty");
            result.push(character);
            rest = &rest[character.len_utf8()..];
        }
    }
    result
}

/// Kinds named by their first keyword alone.
const SINGLE_WORD_KINDS: [&str; 9] = [
    "SET", "SELECT", "USE", "COPY", "GRANT", "REVOKE", "BEGIN", "COMMIT", "START",
];

/// Words between `CREATE` and the object kind that are skipped (`CREATE OR REPLACE VIEW`).
fn is_create_modifier(piece: &str) -> bool {
    let upper_piece = piece.to_ascii_uppercase();
    matches!(upper_piece.as_str(), "OR" | "REPLACE")
        || upper_piece.starts_with("DEFINER=")
        || upper_piece.starts_with("ALGORITHM=")
}

fn plain_statement_kind(text: &str) -> String {
    let pieces: Vec<&str> = text.split_whitespace().take(16).collect();
    let word = |index: usize| leading_word(pieces.get(index).copied().unwrap_or(""));
    let first_word = word(0);
    if SINGLE_WORD_KINDS.contains(&first_word.as_str()) {
        return first_word;
    }
    if first_word == "CREATE" {
        let mut index = 1;
        while index < pieces.len() {
            if is_create_modifier(pieces[index]) {
                index += 1;
            } else if word(index) == "SQL" && word(index + 1) == "SECURITY" {
                index += 3;
            } else {
                break;
            }
        }
        let object_word = word(index);
        if object_word == "UNIQUE" || object_word == "MATERIALIZED" {
            return format!("CREATE {object_word} {}", word(index + 1));
        }
        return format!("CREATE {object_word}");
    }
    let second_word = word(1);
    if second_word.is_empty() {
        return first_word;
    }
    format!("{first_word} {second_word}")
}

/// The letters a piece opens with, in upper case (`TABLE` from `TABLE`, empty from `` `film` ``).
fn leading_word(piece: &str) -> String {
    piece
        .chars()
        .take_while(|c| c.is_ascii_alphabetic() || *c == '_')
        .collect::<String>()
        .to_ascii_uppercase()
}
