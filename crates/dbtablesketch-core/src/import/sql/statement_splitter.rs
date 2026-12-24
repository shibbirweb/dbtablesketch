//! Cuts SQL text into statements the way the TypeScript importer's `splitStatements` does
//! (`sql-statements.ts`, IM-05), so both cores see the same statements on the same lines:
//! comments, strings, quoted names and PostgreSQL dollar quotes are understood, MySQL versioned
//! comments (`/*!40101 ... */`) count as code, `DELIMITER` lines change the statement end, and
//! psql meta commands (`\connect`) and `COPY ... FROM stdin` data are passed over, and a SQLite
//! trigger keeps the `;` inside its body. A SQL Server script is cut at its `GO` lines and, since its
//! statements may lack the `;`, before a line that starts the next one. A statement's line is the line of its first token; an
//! empty statement (`;;`) is dropped.
//!
//! The boundaries come from our own scan (decision D3, spike #306: no dump parses as one file, so
//! every statement is parsed alone); each statement's text is then tokenized once by sqlparser,
//! with the token spans moved to where the statement sits in the whole input. A tokenizer error
//! stays with its statement (kept as [`SqlStatement::tokenizer_error`]), so it fails alone and
//! never fails the file (CR-03.6).

use std::borrow::Cow;
use std::ops::Range;

use sqlparser::tokenizer::{Location, Span, Token, TokenWithSpan, Tokenizer};

use super::SqlFlavor;

/// One statement of the input.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct SqlStatement {
    /// The line its first token is on, counted from 1.
    pub first_line: u64,
    /// sqlparser's tokens, without whitespace, comments and the delimiter, with spans in the
    /// whole input's lines and columns.
    pub tokens: Vec<TokenWithSpan>,
    /// sqlparser's tokenizer message when it could not read the statement; `tokens` then holds
    /// the tokens before the failure.
    pub tokenizer_error: Option<String>,
}

/// Cuts the text into statements read with the flavor's rules.
pub fn split_statements(text: &str, flavor: SqlFlavor) -> Vec<SqlStatement> {
    let mut scanner = StatementScanner::new(text, flavor);
    scanner.scan();
    let markers = &scanner.versioned_comment_markers;
    scanner
        .statement_texts
        .iter()
        .map(|statement_text| tokenize_statement(text, flavor, statement_text, markers))
        .collect()
}

/// What the scan met between or inside statements, in the order of the text: what the SQL
/// formatter (`sql_format/`) must know beside sqlparser's tokens.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct SqlLandmark {
    /// Where it is in the text, in bytes.
    pub range: Range<usize>,
    /// What it is.
    pub kind: SqlLandmarkKind,
}

/// The kind of a [`SqlLandmark`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum SqlLandmarkKind {
    /// The `;`, or the delimiter of a `DELIMITER` line, that ends a statement.
    Delimiter,
    /// A SQL Server statement starts here (an empty range) without a delimiter before it.
    StatementStart,
    /// The `GO` of a line that ends a SQL Server batch, with its count.
    BatchEnd,
    /// A line for the client program: psql's `\connect`, MySQL's `DELIMITER`, sqlcmd's `:setvar`.
    ClientLine,
    /// What follows the `;` of a `COPY ... FROM stdin`: the rest of its line and the rows, up to
    /// and with the `\.` line.
    CopyData,
    /// `/*!40101` or `/*M!100100`: the text after it is code.
    VersionedCommentStart,
    /// The `*/` that ends a versioned comment.
    VersionedCommentEnd,
    /// A comment up to the end of its line.
    LineComment,
    /// A comment between `/*` and `*/`, or up to the end of the text when it is not closed.
    BlockComment,
}

/// The landmarks of the text, read with the flavor's rules.
pub(crate) fn sql_landmarks(text: &str, flavor: SqlFlavor) -> Vec<SqlLandmark> {
    let mut scanner = StatementScanner::new(text, flavor);
    scanner.scan();
    scanner.landmarks
}

/// Every token as the scan reads it, a word without quotes in small letters: what the formatter's
/// tests hold its output against (TL-01.4).
#[cfg(test)]
pub(crate) fn scanned_token_texts(text: &str, flavor: SqlFlavor) -> Vec<String> {
    let mut scanner = StatementScanner::new(text, flavor);
    scanner.scan();
    scanner
        .token_texts
        .into_iter()
        .map(|(kind, token_text)| match kind {
            ScannedKind::Word => token_text.to_lowercase(),
            _ => token_text.to_string(),
        })
        .collect()
}

/// Where one statement is in the input, as the scan found it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct StatementText {
    /// The byte offset its text starts at: its first token, or the MySQL versioned comment that
    /// opens it.
    start: usize,
    /// The line `start` is on.
    start_line: u64,
    /// The byte offset its text ends at, before the delimiter.
    end: usize,
    /// The line its first token is on.
    first_line: u64,
}

/// The multi-character symbols of the TypeScript scanner, longest first where they overlap.
const MULTI_CHARACTER_SYMBOLS: [&str; 10] =
    ["::", "<=", ">=", "<>", "!=", "||", "->>", "->", ":=", "=>"];

/// How far a SQLite statement has come as a `CREATE [TEMP | TEMPORARY] TRIGGER`. As in the
/// `sqlite3` shell, only the `;` after `; END` ends the trigger, so the `END` of a `CASE` does not.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
enum TriggerProgress {
    /// No token yet.
    #[default]
    Unstarted,
    /// After `CREATE`.
    AfterCreate,
    /// After `CREATE TEMP`.
    AfterTemporary,
    /// In the trigger, after any token but the two below.
    Inside,
    /// In the trigger, after a `;`.
    AfterSemicolon,
    /// After `; END`: the next `;` ends the trigger.
    AfterEnd,
    /// The statement is no trigger.
    NotTrigger,
}

impl TriggerProgress {
    /// Where the statement is after one more token.
    fn after(self, kind: ScannedKind, token_text: &str) -> Self {
        let is_word =
            |word: &str| kind == ScannedKind::Word && token_text.eq_ignore_ascii_case(word);
        match self {
            Self::Unstarted if is_word("CREATE") => Self::AfterCreate,
            Self::AfterCreate if is_word("TEMP") || is_word("TEMPORARY") => Self::AfterTemporary,
            Self::AfterCreate | Self::AfterTemporary if is_word("TRIGGER") => Self::Inside,
            Self::AfterSemicolon if is_word("END") => Self::AfterEnd,
            Self::Inside | Self::AfterSemicolon | Self::AfterEnd => {
                if token_text == ";" {
                    Self::AfterSemicolon
                } else {
                    Self::Inside
                }
            }
            _ => Self::NotTrigger,
        }
    }

    /// Whether a `;` here belongs to the trigger's body.
    fn is_inside(self) -> bool {
        matches!(self, Self::Inside | Self::AfterSemicolon)
    }
}

/// Words that start a SQL Server statement on a line of its own, without a `;` before it.
pub(crate) const BATCH_STATEMENT_WORDS: [&str; 18] = [
    "CREATE", "ALTER", "DROP", "EXEC", "EXECUTE", "INSERT", "BULK", "SET", "USE", "PRINT",
    "DECLARE", "GRANT", "DENY", "COMMIT", "IF", "ELSE", "BEGIN", "END",
];

/// After these, the statement they lead to may follow on the same line.
const BATCH_CONTROL_WORDS: [&str; 4] = ["IF", "ELSE", "BEGIN", "END"];

/// How far a SQL Server statement has come: as an object whose body runs to the end of its batch
/// (`CREATE [OR ALTER] PROCEDURE`), or as `IF`, after which the next statement needs no new line.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
enum BatchProgress {
    /// No token yet.
    #[default]
    Unstarted,
    /// After `CREATE` or `ALTER`.
    AfterCreate,
    /// After `CREATE OR`.
    AfterOr,
    /// After `CREATE OR ALTER`.
    AfterOrAlter,
    /// In a procedure, a function, a trigger or a view.
    InsideObject,
    /// After one of [`BATCH_CONTROL_WORDS`].
    Control,
    /// Any other statement.
    Other,
}

impl BatchProgress {
    /// Where the statement is after one more token.
    fn after(self, kind: ScannedKind, token_text: &str) -> Self {
        let is_any = |words: &[&str]| kind == ScannedKind::Word && is_any_of(token_text, words);
        match self {
            Self::Unstarted if is_any(&["CREATE", "ALTER"]) => Self::AfterCreate,
            Self::Unstarted if is_any(&BATCH_CONTROL_WORDS) => Self::Control,
            Self::AfterCreate if is_any(&["OR"]) => Self::AfterOr,
            Self::AfterOr if is_any(&["ALTER"]) => Self::AfterOrAlter,
            Self::AfterCreate | Self::AfterOrAlter
                if is_any(&["PROCEDURE", "PROC", "FUNCTION", "TRIGGER", "VIEW"]) =>
            {
                Self::InsideObject
            }
            Self::InsideObject | Self::Control => self,
            _ => Self::Other,
        }
    }
}

/// Whether the word is one of these, ignoring case.
fn is_any_of(word: &str, words: &[&str]) -> bool {
    words.iter().any(|known| word.eq_ignore_ascii_case(known))
}

/// What the scan keeps of a statement's tokens: enough to tell a `COPY ... FROM stdin` and a SQLite
/// trigger.
#[derive(Debug, Default)]
struct StatementProgress {
    /// The first token's byte offset and line, once the statement has a token.
    first_token: Option<(usize, u64)>,
    /// The byte offset and line of the MySQL versioned comment that opened the statement.
    versioned_comment_start: Option<(usize, u64)>,
    /// Whether the first token is the word `COPY`.
    is_copy: bool,
    /// Whether the last token was the word `FROM`.
    follows_from: bool,
    /// Whether a `FROM` was followed by a token whose value is `STDIN`.
    reads_standard_input: bool,
    /// How far a SQLite statement has come as a trigger.
    trigger: TriggerProgress,
    /// How far a SQL Server statement has come.
    batch: BatchProgress,
    /// How many parentheses are open.
    parenthesis_depth: i64,
}

struct StatementScanner<'text> {
    text: &'text str,
    bytes: &'text [u8],
    flavor: SqlFlavor,
    position: usize,
    line: u64,
    delimiter: String,
    is_inside_versioned_comment: bool,
    /// Where the MySQL versioned comment markers (`/*!40101`, `/*M!100100` and their `*/`) are,
    /// in input order: the statement is tokenized with them as spaces, so sqlparser reads their
    /// inside as code with the spans it has in the input.
    versioned_comment_markers: Vec<Range<usize>>,
    statement: StatementProgress,
    statement_texts: Vec<StatementText>,
    landmarks: Vec<SqlLandmark>,
    #[cfg(test)]
    token_texts: Vec<(ScannedKind, &'text str)>,
}

/// The kind of a token, as far as the scan needs it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ScannedKind {
    Word,
    Quoted,
    Text,
    Other,
}

impl<'text> StatementScanner<'text> {
    fn new(text: &'text str, flavor: SqlFlavor) -> Self {
        Self {
            text,
            bytes: text.as_bytes(),
            flavor,
            position: 0,
            line: 1,
            delimiter: String::from(";"),
            is_inside_versioned_comment: false,
            versioned_comment_markers: Vec::new(),
            statement: StatementProgress::default(),
            statement_texts: Vec::new(),
            landmarks: Vec::new(),
            #[cfg(test)]
            token_texts: Vec::new(),
        }
    }

    fn mark(&mut self, kind: SqlLandmarkKind, range: Range<usize>) {
        self.landmarks.push(SqlLandmark { range, kind });
    }

    fn scan(&mut self) {
        while self.position < self.bytes.len() {
            self.scan_next();
        }
        self.end_statement(self.bytes.len());
    }

    fn byte(&self, offset: usize) -> Option<u8> {
        self.bytes.get(self.position + offset).copied()
    }

    /// Moves to `target`, counting the line breaks passed.
    fn advance_to(&mut self, target: usize) {
        let target = target.min(self.bytes.len());
        self.line += self.bytes[self.position..target]
            .iter()
            .filter(|byte| **byte == b'\n')
            .count() as u64;
        self.position = target;
    }

    fn skip_to_line_end(&mut self) {
        self.position = self.bytes[self.position..]
            .iter()
            .position(|byte| *byte == b'\n')
            .map_or(self.bytes.len(), |offset| self.position + offset);
    }

    /// Passes over a line for the client program, which is no SQL.
    fn skip_client_line(&mut self) {
        let line_start = self.position;
        self.skip_to_line_end();
        self.mark(SqlLandmarkKind::ClientLine, line_start..self.position);
    }

    fn is_at_line_start(&self) -> bool {
        let before = self.bytes[..self.position]
            .iter()
            .rposition(|byte| *byte != b' ' && *byte != b'\t');
        before.is_none_or(|offset| self.bytes[offset] == b'\n')
    }

    fn has_tokens(&self) -> bool {
        self.statement.first_token.is_some()
    }

    fn end_statement(&mut self, end: usize) {
        let statement = std::mem::take(&mut self.statement);
        let Some((first_token_start, first_line)) = statement.first_token else {
            return;
        };
        let (start, start_line) = statement
            .versioned_comment_start
            .unwrap_or((first_token_start, first_line));
        self.statement_texts.push(StatementText {
            start,
            start_line,
            end,
            first_line,
        });
        if statement.is_copy && statement.reads_standard_input {
            self.skip_copy_data();
        }
    }

    /// PostgreSQL `COPY table (...) FROM stdin;` is followed by data lines up to `\.`.
    fn skip_copy_data(&mut self) {
        let data_start = self.position;
        self.skip_copy_rows();
        self.mark(SqlLandmarkKind::CopyData, data_start..self.position);
    }

    fn skip_copy_rows(&mut self) {
        self.skip_to_line_end();
        while self.position < self.bytes.len() {
            self.advance_to(self.position + 1);
            let line_start = self.position;
            self.skip_to_line_end();
            if self.text[line_start..self.position].trim_matches(is_javascript_whitespace) == "\\."
            {
                return;
            }
        }
    }

    fn scan_next(&mut self) {
        let current = self.bytes[self.position];
        let next = self.byte(1);
        let character = self.text[self.position..]
            .chars()
            .next()
            .unwrap_or_default();
        if is_javascript_whitespace(character) {
            self.advance_to(self.position + character.len_utf8());
            return;
        }
        if !self.has_tokens() && self.is_at_line_start() {
            if current == b'\\' {
                // A psql meta command (`\connect db`, `\restrict key`) runs to the end of its line.
                self.skip_client_line();
                return;
            }
            if self.flavor == SqlFlavor::MySql
                && let Some(delimiter) = delimiter_line(&self.text[self.position..])
            {
                self.delimiter = delimiter;
                self.skip_client_line();
                return;
            }
        }
        if self.flavor == SqlFlavor::SqlServer && self.scan_batch_line() {
            return;
        }
        if self.bytes[self.position..].starts_with(self.delimiter.as_bytes())
            && !self.statement.trigger.is_inside()
            && self.statement.batch != BatchProgress::InsideObject
        {
            let delimiter_start = self.position;
            self.advance_to(self.position + self.delimiter.len());
            self.mark(SqlLandmarkKind::Delimiter, delimiter_start..self.position);
            self.end_statement(delimiter_start);
            return;
        }
        match (current, next) {
            (b'-', Some(b'-')) => self.scan_line_comment(),
            (b'#', _) if self.flavor == SqlFlavor::MySql => self.scan_line_comment(),
            (b'*', Some(b'/')) if self.is_inside_versioned_comment => {
                self.is_inside_versioned_comment = false;
                self.versioned_comment_markers
                    .push(self.position..self.position + 2);
                self.mark(
                    SqlLandmarkKind::VersionedCommentEnd,
                    self.position..self.position + 2,
                );
                self.advance_to(self.position + 2);
            }
            (b'/', Some(b'*')) => self.scan_block_comment(),
            (b'\'', _) => {
                let end = self.string_end(self.position, self.flavor == SqlFlavor::MySql);
                self.push(ScannedKind::Text, self.position, end);
            }
            (b'"', _) => {
                let end = self.quoted_end(b'"', self.flavor == SqlFlavor::MySql);
                self.push(ScannedKind::Quoted, self.position, end);
            }
            (b'`', _) if self.flavor != SqlFlavor::SqlServer => {
                let end = self.quoted_end(b'`', false);
                self.push(ScannedKind::Quoted, self.position, end);
            }
            (b'[', _) if self.flavor == SqlFlavor::Sqlite => {
                // A `]` cannot be written inside the name, so the first one ends it.
                let end = self.text[self.position..]
                    .find(']')
                    .map_or(self.bytes.len(), |offset| self.position + offset + 1);
                self.push(ScannedKind::Quoted, self.position, end);
            }
            (b'[', _) if self.flavor == SqlFlavor::SqlServer => {
                let end = self.quoted_end(b']', false);
                self.push(ScannedKind::Quoted, self.position, end);
            }
            (b'$', _) if self.flavor == SqlFlavor::PostgreSql && self.scan_dollar_string() => {}
            _ if current.is_ascii_digit()
                || (current == b'.' && next.is_some_and(|byte| byte.is_ascii_digit())) =>
            {
                let end = self.position + number_length(&self.bytes[self.position..]);
                self.push(ScannedKind::Other, self.position, end);
            }
            _ if is_word_start(current) || self.is_sqlserver_word_byte(current) => self.scan_word(),
            _ => {
                let rest = &self.text[self.position..];
                let length = MULTI_CHARACTER_SYMBOLS
                    .iter()
                    .find(|symbol| rest.starts_with(*symbol))
                    .map_or(character.len_utf8(), |symbol| symbol.len());
                self.push(ScannedKind::Other, self.position, self.position + length);
            }
        }
    }

    /// Records a token from `start` to `end` and moves past it.
    fn push(&mut self, kind: ScannedKind, start: usize, end: usize) {
        let end = end.min(self.bytes.len());
        let line = self.line;
        #[cfg(test)]
        self.token_texts.push((kind, &self.text[start..end]));
        let statement = &mut self.statement;
        if statement.first_token.is_none() {
            statement.first_token = Some((start, line));
            statement.is_copy =
                kind == ScannedKind::Word && self.text[start..end].to_uppercase() == "COPY";
        } else if statement.is_copy && statement.follows_from {
            let value = token_value(kind, &self.text[start..end], self.flavor);
            if value.to_uppercase() == "STDIN" {
                statement.reads_standard_input = true;
            }
        }
        if self.flavor == SqlFlavor::Sqlite {
            statement.trigger = statement.trigger.after(kind, &self.text[start..end]);
        }
        if self.flavor == SqlFlavor::SqlServer {
            statement.batch = statement.batch.after(kind, &self.text[start..end]);
            statement.parenthesis_depth += match &self.text[start..end] {
                "(" => 1,
                ")" => -1,
                _ => 0,
            };
        }
        statement.follows_from = statement.is_copy
            && kind == ScannedKind::Word
            && self.text[start..end].to_uppercase() == "FROM";
        self.advance_to(end);
    }

    fn scan_line_comment(&mut self) {
        let start = self.position;
        self.skip_to_line_end();
        self.mark(SqlLandmarkKind::LineComment, start..self.position);
    }

    fn scan_block_comment(&mut self) {
        // MySQL runs the inside of `/*!40101 ... */` and MariaDB of `/*M!100100 ... */`.
        if self.flavor == SqlFlavor::MySql
            && let Some(opener_length) =
                versioned_comment_opener_length(&self.bytes[self.position..])
        {
            if !self.has_tokens() && self.statement.versioned_comment_start.is_none() {
                self.statement.versioned_comment_start = Some((self.position, self.line));
            }
            self.is_inside_versioned_comment = true;
            self.versioned_comment_markers
                .push(self.position..self.position + opener_length);
            self.mark(
                SqlLandmarkKind::VersionedCommentStart,
                self.position..self.position + opener_length,
            );
            self.advance_to(self.position + opener_length);
            return;
        }
        let end = if matches!(self.flavor, SqlFlavor::SqlServer | SqlFlavor::PostgreSql) {
            self.nested_comment_end()
        } else {
            self.text[self.position + 2..]
                .find("*/")
                .map_or(self.bytes.len(), |offset| self.position + 2 + offset + 2)
        };
        self.mark(SqlLandmarkKind::BlockComment, self.position..end);
        self.advance_to(end);
    }

    /// Where the block comment at the scan position ends; SQL Server's and PostgreSQL's hold others.
    fn nested_comment_end(&self) -> usize {
        let mut cursor = self.position;
        let mut depth = 0_u32;
        while cursor < self.bytes.len() {
            let rest = &self.bytes[cursor..];
            if rest.starts_with(b"/*") {
                depth += 1;
                cursor += 2;
            } else if rest.starts_with(b"*/") {
                depth -= 1;
                cursor += 2;
                if depth == 0 {
                    return cursor;
                }
            } else {
                cursor += 1;
            }
        }
        self.bytes.len()
    }

    /// Takes a `GO` line of SQL Server, or a line for `sqlcmd` (`:setvar name value`); false when
    /// none is here.
    fn scan_batch_line(&mut self) -> bool {
        let is_sqlcmd_line = !self.has_tokens()
            && self.byte(0) == Some(b':')
            && self.byte(1).is_some_and(|byte| byte.is_ascii_alphabetic());
        let batch_end = batch_end_length(&self.bytes[self.position..]);
        if (!is_sqlcmd_line && batch_end.is_none()) || !self.is_at_line_start() {
            return false;
        }
        if let Some(length) = batch_end {
            let statement_end = self.position;
            self.advance_to(self.position + length);
            self.mark(SqlLandmarkKind::BatchEnd, statement_end..self.position);
            self.end_statement(statement_end);
        } else {
            self.skip_client_line();
        }
        true
    }

    /// Whether a SQL Server word at the scan position starts the next statement.
    fn starts_batch_statement(&self, word: &str) -> bool {
        self.flavor == SqlFlavor::SqlServer
            && self.has_tokens()
            && self.statement.parenthesis_depth <= 0
            && self.statement.batch != BatchProgress::InsideObject
            && is_any_of(word, &BATCH_STATEMENT_WORDS)
            && (self.statement.batch == BatchProgress::Control || self.is_at_line_start())
            && !continues_statement(word, &self.text[self.position + word.len()..])
    }

    /// Whether the byte is one that only SQL Server's words hold: `@` (variables) and `#`
    /// (temporary tables).
    fn is_sqlserver_word_byte(&self, byte: u8) -> bool {
        self.flavor == SqlFlavor::SqlServer && matches!(byte, b'@' | b'#')
    }

    /// The end of a string whose opening quote is at `quote`.
    fn string_end(&self, quote: usize, has_backslash_escapes: bool) -> usize {
        closing_quote_end(self.bytes, quote, b'\'', has_backslash_escapes)
    }

    /// The end of a quoted name whose opening quote is at the scan position.
    fn quoted_end(&self, quote: u8, has_backslash_escapes: bool) -> usize {
        closing_quote_end(self.bytes, self.position, quote, has_backslash_escapes)
    }

    /// PostgreSQL `$tag$ ... $tag$` (function bodies); false when the `$` starts no such string.
    fn scan_dollar_string(&mut self) -> bool {
        let Some(tag_length) = dollar_tag_length(&self.bytes[self.position..]) else {
            return false;
        };
        let tag = &self.text[self.position..self.position + tag_length];
        let end = self.text[self.position + tag_length..]
            .find(tag)
            .map_or(self.bytes.len(), |offset| {
                self.position + tag_length + offset + tag_length
            });
        self.push(ScannedKind::Text, self.position, end);
        true
    }

    fn scan_word(&mut self) {
        let start = self.position;
        let end = start
            + self.bytes[start + 1..]
                .iter()
                .position(|byte| !is_word_part(*byte) && !self.is_sqlserver_word_byte(*byte))
                .map_or(self.bytes.len() - start, |offset| offset + 1);
        let word = &self.text[start..end];
        if self.starts_batch_statement(word) {
            self.mark(SqlLandmarkKind::StatementStart, start..start);
            self.end_statement(start);
        }
        // A prefixed string: E'a\n' (PostgreSQL), b'1', x'ff', N'text' and _utf8mb4'text' (MySQL).
        if self.bytes.get(end) == Some(&b'\'') && is_string_prefix(word) {
            let has_backslash_escapes =
                self.flavor == SqlFlavor::MySql || word.eq_ignore_ascii_case("e");
            let string_end = self.string_end(end, has_backslash_escapes);
            self.push(ScannedKind::Text, start, string_end);
            return;
        }
        self.push(ScannedKind::Word, start, end);
    }
}

/// The length of a `GO` line of SQL Server up to its end or its comment
/// (`/go(?:[ \t]+\d+)?[ \t]*(?=[\r\n]|--|\/\*|$)/iy`).
fn batch_end_length(rest: &[u8]) -> Option<usize> {
    if !rest.get(..2)?.eq_ignore_ascii_case(b"go") {
        return None;
    }
    let length_of = |start: usize, is_part: fn(&u8) -> bool| {
        rest[start..]
            .iter()
            .take_while(|byte| is_part(byte))
            .count()
    };
    let is_space: fn(&u8) -> bool = |byte| matches!(byte, b' ' | b'\t');
    let mut length = 2 + length_of(2, is_space);
    if length > 2 {
        length += length_of(length, u8::is_ascii_digit);
        length += length_of(length, is_space);
    }
    let after = &rest[length..];
    let is_end = matches!(after.first(), None | Some(b'\r' | b'\n'))
        || after.starts_with(b"--")
        || after.starts_with(b"/*");
    is_end.then_some(length)
}

/// Whether a word of [`BATCH_STATEMENT_WORDS`] goes on with the statement before it: `ALTER COLUMN`
/// and `DROP CONSTRAINT` of an `ALTER TABLE`, `SET NULL` of a foreign key.
fn continues_statement(word: &str, after_word: &str) -> bool {
    let next = after_word.trim_start_matches(is_javascript_whitespace);
    if word.eq_ignore_ascii_case("SET") && next.starts_with('(') {
        return true;
    }
    if next.len() == after_word.len() {
        return false;
    }
    let next_length = next
        .bytes()
        .take_while(|byte| byte.is_ascii_alphanumeric() || *byte == b'_')
        .count();
    let next_words: &[&str] = if word.eq_ignore_ascii_case("SET") {
        &["NULL", "DEFAULT"]
    } else if is_any_of(word, &["ALTER", "DROP"]) {
        &["COLUMN", "CONSTRAINT", "PERIOD"]
    } else {
        &[]
    };
    is_any_of(&next[..next_length], next_words)
}

/// Whitespace as JavaScript's `\s` and `trim` see it.
fn is_javascript_whitespace(character: char) -> bool {
    matches!(
        character,
        '\t' | '\n' | '\u{0b}' | '\u{0c}' | '\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200a}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202f}'
                | '\u{205f}'
                | '\u{3000}'
                | '\u{feff}'
    )
}

/// `[A-Za-z_\u0080-￿]`: every byte of a character past ASCII counts.
fn is_word_start(byte: u8) -> bool {
    byte.is_ascii_alphabetic() || byte == b'_' || byte >= 0x80
}

/// `[A-Za-z0-9_$\u0080-￿]`.
fn is_word_part(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'$' || byte >= 0x80
}

/// `^([ebnx]|_[a-z0-9]+)$`, ignoring case.
fn is_string_prefix(word: &str) -> bool {
    match word.as_bytes() {
        [letter] => matches!(letter.to_ascii_lowercase(), b'e' | b'b' | b'n' | b'x'),
        [b'_', rest @ ..] => !rest.is_empty() && rest.iter().all(u8::is_ascii_alphanumeric),
        _ => false,
    }
}

/// The new delimiter of a `DELIMITER <x>` line (`/^delimiter[ \t]+(\S+)/i` on the next 64
/// characters).
fn delimiter_line(rest: &str) -> Option<String> {
    let window = match rest.char_indices().nth(64) {
        Some((end, _)) => &rest[..end],
        None => rest,
    };
    let keyword = window.get(..9)?;
    if !keyword.eq_ignore_ascii_case("delimiter") {
        return None;
    }
    let after_keyword = &window[9..];
    let after_spaces = after_keyword.trim_start_matches([' ', '\t']);
    if after_spaces.len() == after_keyword.len() {
        return None;
    }
    let delimiter: String = after_spaces
        .chars()
        .take_while(|character| !is_javascript_whitespace(*character))
        .collect();
    (!delimiter.is_empty()).then_some(delimiter)
}

/// The version of a comment no server runs, being above every version (`mariadb-dump` line 1).
const NEVER_RUN_VERSION: &[u8] = b"999999";

/// The length of `/*!`, `/*M!` and the version digits after them (`/^\/\*M?!\d*/`), or `None`
/// for a comment no server runs.
fn versioned_comment_opener_length(rest: &[u8]) -> Option<usize> {
    let after_opener = rest.strip_prefix(b"/*")?;
    let after_marker = after_opener
        .strip_prefix(b"M!")
        .or_else(|| after_opener.strip_prefix(b"!"))?;
    let digits = after_marker
        .iter()
        .take_while(|byte| byte.is_ascii_digit())
        .count();
    if &after_marker[..digits] == NEVER_RUN_VERSION {
        return None;
    }
    Some(rest.len() - after_marker.len() + digits)
}

/// The length of a `$tag$` opener (`/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/` on the next 64 characters).
fn dollar_tag_length(rest: &[u8]) -> Option<usize> {
    let window = &rest[..rest.len().min(64)];
    let after_dollar = window.strip_prefix(b"$")?;
    let tag_length = match after_dollar.first() {
        Some(first) if first.is_ascii_alphabetic() || *first == b'_' => after_dollar
            .iter()
            .take_while(|byte| byte.is_ascii_alphanumeric() || **byte == b'_')
            .count(),
        _ => 0,
    };
    (after_dollar.get(tag_length) == Some(&b'$')).then_some(tag_length + 2)
}

/// The end of a quoted run opened at `open`: a doubled quote is one quote, and with backslash
/// escapes a backslash takes the next character along. Unterminated runs end with the text.
fn closing_quote_end(bytes: &[u8], open: usize, quote: u8, has_backslash_escapes: bool) -> usize {
    let mut cursor = open + 1;
    while cursor < bytes.len() {
        let byte = bytes[cursor];
        if byte == b'\\' && has_backslash_escapes {
            // The backslash takes the whole next character along, however many bytes it has.
            cursor += 1 + bytes.get(cursor + 1).map_or(1, |lead| utf8_length(*lead));
            continue;
        }
        if byte == quote {
            if bytes.get(cursor + 1) == Some(&quote) {
                cursor += 2;
                continue;
            }
            return cursor + 1;
        }
        cursor += 1;
    }
    cursor.min(bytes.len())
}

/// How many bytes the UTF-8 character opened by `lead` has.
fn utf8_length(lead: u8) -> usize {
    match lead {
        0xf0.. => 4,
        0xe0.. => 3,
        0xc0.. => 2,
        _ => 1,
    }
}

/// The length of a number (`/^(0x[0-9a-f]+|(\d+\.?\d*|\.\d+)(e[+-]?\d+)?)/i`).
fn number_length(rest: &[u8]) -> usize {
    let digits_from = |start: usize| {
        rest[start.min(rest.len())..]
            .iter()
            .take_while(|byte| byte.is_ascii_digit())
            .count()
    };
    if rest.len() > 2 && rest[0] == b'0' && rest[1].eq_ignore_ascii_case(&b'x') {
        let hex_digits = rest[2..]
            .iter()
            .take_while(|byte| byte.is_ascii_hexdigit())
            .count();
        if hex_digits > 0 {
            return 2 + hex_digits;
        }
    }
    let mut length = digits_from(0);
    if length > 0 {
        if rest.get(length) == Some(&b'.') {
            length += 1;
            length += digits_from(length);
        }
    } else {
        // `.5`: the caller checked a digit follows the point.
        length = 1 + digits_from(1);
    }
    if rest
        .get(length)
        .is_some_and(|byte| byte.eq_ignore_ascii_case(&b'e'))
    {
        let sign_length = usize::from(matches!(rest.get(length + 1), Some(b'+' | b'-')));
        let exponent_digits = digits_from(length + 1 + sign_length);
        if exponent_digits > 0 {
            length += 1 + sign_length + exponent_digits;
        }
    }
    length
}

/// A token's value as the TypeScript scanner gives it: unquoted and unescaped for quoted names
/// and strings, the text itself otherwise. Only `COPY ... FROM <value>` asks for it.
fn token_value(kind: ScannedKind, token_text: &str, flavor: SqlFlavor) -> String {
    let is_mysql = flavor == SqlFlavor::MySql;
    match kind {
        ScannedKind::Word | ScannedKind::Other => token_text.to_string(),
        ScannedKind::Quoted => {
            let quote = match token_text.chars().next() {
                Some('[') => ']',
                Some(quote) => quote,
                None => '"',
            };
            unquote(&token_text[1..], quote, quote == '"' && is_mysql)
        }
        ScannedKind::Text => {
            if let Some(tag_length) = dollar_tag_length(token_text.as_bytes()) {
                let body = &token_text[tag_length..];
                let tag = &token_text[..tag_length];
                return body.strip_suffix(tag).unwrap_or(body).to_string();
            }
            let quote = token_text.find('\'').unwrap_or(0);
            let prefix = &token_text[..quote];
            let has_backslash_escapes = is_mysql || prefix.eq_ignore_ascii_case("e");
            unquote(&token_text[quote + 1..], '\'', has_backslash_escapes)
        }
    }
}

/// The value of a quoted run after its opening quote.
fn unquote(rest: &str, quote: char, has_backslash_escapes: bool) -> String {
    let mut value = String::new();
    let mut characters = rest.chars().peekable();
    while let Some(character) = characters.next() {
        if character == '\\' && has_backslash_escapes {
            if let Some(escaped) = characters.next() {
                value.push(match escaped {
                    'n' => '\n',
                    'r' => '\r',
                    't' => '\t',
                    '0' => '\0',
                    'Z' => '\u{1a}',
                    other => other,
                });
            }
            continue;
        }
        if character == quote {
            if characters.peek() == Some(&quote) {
                characters.next();
                value.push(quote);
                continue;
            }
            break;
        }
        value.push(character);
    }
    value
}

/// Tokenizes one statement's text with sqlparser and moves the spans to the whole input.
fn tokenize_statement(
    text: &str,
    flavor: SqlFlavor,
    statement_text: &StatementText,
    versioned_comment_markers: &[Range<usize>],
) -> SqlStatement {
    let source = without_versioned_comment_markers(
        &text[statement_text.start..statement_text.end],
        statement_text.start,
        versioned_comment_markers,
    );
    let line_start = text[..statement_text.start]
        .rfind('\n')
        .map_or(0, |newline| newline + 1);
    let column_of_start = text[line_start..statement_text.start].chars().count() as u64 + 1;
    let mut tokens = Vec::new();
    let tokenizer_error = Tokenizer::new(flavor.sqlparser_dialect(), &source)
        .tokenize_with_location_into_buf(&mut tokens)
        .err()
        .map(|error| error.message);
    let tokens = tokens
        .into_iter()
        .filter(|token| !matches!(token.token, Token::Whitespace(_)))
        .map(|token| TokenWithSpan {
            span: Span::new(
                moved_location(token.span.start, statement_text.start_line, column_of_start),
                moved_location(token.span.end, statement_text.start_line, column_of_start),
            ),
            token: token.token,
        })
        .collect();
    SqlStatement {
        first_line: statement_text.first_line,
        tokens,
        tokenizer_error,
    }
}

/// The statement's text with the versioned comment markers inside it as spaces (the markers are
/// ASCII, so every other character keeps its line and column).
fn without_versioned_comment_markers<'source>(
    source: &'source str,
    source_start: usize,
    markers: &[Range<usize>],
) -> Cow<'source, str> {
    let source_end = source_start + source.len();
    let first_marker = markers.partition_point(|marker| marker.end <= source_start);
    let inside: Vec<&Range<usize>> = markers[first_marker..]
        .iter()
        .take_while(|marker| marker.start < source_end)
        .collect();
    if inside.is_empty() {
        return Cow::Borrowed(source);
    }
    let mut bytes = source.as_bytes().to_vec();
    for marker in inside {
        let start = marker.start.max(source_start) - source_start;
        let end = marker.end.min(source_end) - source_start;
        bytes[start..end].fill(b' ');
    }
    Cow::Owned(String::from_utf8(bytes).expect("only ASCII markers became spaces"))
}

/// A location in a statement's text moved to the whole input; columns move on the first line
/// only.
fn moved_location(location: Location, line_of_start: u64, column_of_start: u64) -> Location {
    if location.line == 0 {
        return location;
    }
    let column = if location.line == 1 {
        location.column + column_of_start - 1
    } else {
        location.column
    };
    Location::new(location.line + line_of_start - 1, column)
}
