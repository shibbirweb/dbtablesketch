//! The text cut into statements of tokens for the formatter (TL-01.4). The importer's scan tells
//! where statements end, which lines are no SQL and where the comments are
//! (`statement_splitter.rs`, its landmarks); sqlparser's tokenizer reads the code between them.
//! It does not get the comments: it reads PostgreSQL's `~-- note` as an operator and a name. A token is a place in the text, so it goes
//! out as it was written, never through sqlparser's `Display`.

use std::ops::Range;

use sqlparser::tokenizer::{Location, Token, Tokenizer};

use crate::import::sql::{
    BATCH_STATEMENT_WORDS, SqlFlavor, SqlLandmark, SqlLandmarkKind, sql_landmarks,
};
use crate::sqlite_reserved_words::holds_word;

/// What a token is, as far as the layout asks. A word starts as [`TokenKind::Identifier`]; its
/// place then tells more (`word_kinds.rs`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenKind {
    /// A name, or a word nothing else is known of.
    Identifier,
    /// A word of the language.
    Keyword,
    /// A data type.
    DataType,
    /// The name of a called function.
    Function,
    /// A word whose letters stay as written: `@name`, the `N` of `N'text'`.
    FixedWord,
    /// A name in quotes.
    QuotedName,
    /// A string of any kind.
    Text,
    /// A number.
    Number,
    /// `?`, `$1` and the like.
    Placeholder,
    /// Characters operators are made of, all that stand together.
    Operator,
    /// Any other character: `.`, `::`, `[`.
    Symbol,
    /// `,`
    Comma,
    /// `(`
    OpenBracket,
    /// `)`
    CloseBracket,
    /// `;`, or the delimiter of a `DELIMITER` line.
    Delimiter,
    /// A comment to the end of its line.
    LineComment,
    /// A comment that ends itself.
    BlockComment,
    /// `/*!40101`
    VersionedCommentStart,
    /// The `*/` of a versioned comment.
    VersionedCommentEnd,
}

impl TokenKind {
    /// Whether the token is a comment of any kind.
    pub fn is_comment(self) -> bool {
        matches!(self, Self::LineComment | Self::BlockComment)
    }

    /// Whether the token is SQL a server reads, and not a comment or a versioned comment's marker.
    pub fn is_code(self) -> bool {
        !self.is_comment()
            && !matches!(
                self,
                Self::VersionedCommentStart | Self::VersionedCommentEnd
            )
    }
}

/// One token of the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FormatToken<'text> {
    /// What it is.
    pub kind: TokenKind,
    /// The token as written.
    pub text: &'text str,
    /// The white space before it, as written.
    pub space_before: &'text str,
}

impl FormatToken<'_> {
    /// Whether any white space is before it.
    pub fn has_space_before(&self) -> bool {
        !self.space_before.is_empty()
    }

    /// Whether a line break is before it.
    pub fn has_line_break_before(&self) -> bool {
        self.space_before.contains(['\n', '\r'])
    }

    /// Whether it is this word, not in quotes, ignoring case.
    pub fn is_word(&self, word: &str) -> bool {
        self.is_unquoted_word() && self.text.eq_ignore_ascii_case(word)
    }

    /// Whether it is a word without quotes.
    pub fn is_unquoted_word(&self) -> bool {
        matches!(
            self.kind,
            TokenKind::Identifier | TokenKind::Keyword | TokenKind::DataType | TokenKind::Function
        )
    }
}

/// A part of the text, in order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ScriptPart<'text> {
    /// A statement with its delimiter, if it has one, as the last token; or comments alone.
    Statement(Vec<FormatToken<'text>>),
    /// A `GO`.
    BatchEnd(&'text str),
    /// A line for the client program.
    ClientLine(&'text str),
    /// What follows a `COPY ... FROM stdin;`, kept to the letter.
    CopyData(&'text str),
}

/// Follows a SQL Server statement word by word. The scan starts a statement at some words that
/// start a line, though they can go on with the one before: `SET` of an `UPDATE`, `ELSE` and
/// `END` of a `CASE`.
#[derive(Debug, Default)]
pub struct BatchStatement<'text> {
    first_word: Option<&'text str>,
    last_word: Option<&'text str>,
    open_cases: usize,
    /// Below zero after more closing brackets than opening ones, as the scan counts them.
    open_brackets: i64,
}

impl<'text> BatchStatement<'text> {
    /// Takes the statement's next token.
    pub fn take(&mut self, token: &FormatToken<'text>) {
        if !token.kind.is_code() {
            return;
        }
        self.first_word = self.first_word.or(Some(token.text));
        self.last_word = Some(token.text);
        if token.is_word("case") {
            self.open_cases += 1;
        } else if token.is_word("end") {
            self.open_cases = self.open_cases.saturating_sub(1);
        } else if token.kind == TokenKind::OpenBracket {
            self.open_brackets += 1;
        } else if token.kind == TokenKind::CloseBracket {
            self.open_brackets -= 1;
        }
    }

    /// Whether the statement is `IF`, `BEGIN` and the like, after which the next one can follow on
    /// the same line.
    fn is_control(&self) -> bool {
        self.first_word
            .is_some_and(|first| holds_word("if else begin end", first))
    }

    /// Whether the word goes on with the statement when it starts a line.
    pub fn goes_on_with(&self, word: &str) -> bool {
        let starts_with = |words: &str| {
            self.first_word
                .is_some_and(|first| holds_word(words, first))
        };
        match word.to_ascii_lowercase().as_str() {
            "else" | "end" => self.open_cases > 0,
            "set" => starts_with("update merge with alter"),
            "insert" => {
                starts_with("with")
                    || self
                        .last_word
                        .is_some_and(|last| last.eq_ignore_ascii_case("then"))
            }
            "exec" | "execute" => starts_with("insert"),
            _ => false,
        }
    }

    /// Whether the token would start a statement, or end the batch, if it started a line.
    pub fn would_end_before(&self, token: &FormatToken<'_>) -> bool {
        token.is_word("go")
            || (token.is_unquoted_word()
                && self.first_word.is_some()
                && self.open_brackets <= 0
                && BATCH_STATEMENT_WORDS.iter().any(|word| token.is_word(word))
                && !self.goes_on_with(token.text))
    }
}

/// Why a text cannot be cut into tokens.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TokenProblem {
    /// Where the token that cannot be read starts, in bytes.
    pub offset: usize,
    /// One sentence for people, without the place.
    pub message: String,
}

/// Cuts the text into its parts.
pub fn read_script(text: &str, flavor: SqlFlavor) -> Result<Vec<ScriptPart<'_>>, TokenProblem> {
    let mut reader = ScriptReader {
        text,
        flavor,
        parts: Vec::new(),
        statement: Vec::new(),
        token_end: 0,
        batch_statement: BatchStatement::default(),
    };
    let landmarks = sql_landmarks(text, flavor);
    if let Some(offset) = unclosed_versioned_comment(&landmarks) {
        return Err(unclosed("comment", offset));
    }
    let mut position = 0;
    for SqlLandmark { range, kind } in landmarks {
        reader.read_tokens(position..range.start)?;
        position = range.end;
        reader.pass_landmark(range, kind)?;
    }
    reader.read_tokens(position..text.len())?;
    reader.end_statement();
    Ok(reader.parts)
}

/// Where a versioned comment starts that nothing ends.
fn unclosed_versioned_comment(landmarks: &[SqlLandmark]) -> Option<usize> {
    let last_marker = landmarks.iter().rev().find(|landmark| {
        matches!(
            landmark.kind,
            SqlLandmarkKind::VersionedCommentStart | SqlLandmarkKind::VersionedCommentEnd
        )
    })?;
    (last_marker.kind == SqlLandmarkKind::VersionedCommentStart).then_some(last_marker.range.start)
}

fn unclosed(what: &str, offset: usize) -> TokenProblem {
    TokenProblem {
        offset,
        message: format!("This {what} is not closed"),
    }
}

struct ScriptReader<'text> {
    text: &'text str,
    flavor: SqlFlavor,
    parts: Vec<ScriptPart<'text>>,
    statement: Vec<FormatToken<'text>>,
    /// Where the last token ended: what is between it and the next one is white space.
    token_end: usize,
    batch_statement: BatchStatement<'text>,
}

impl<'text> ScriptReader<'text> {
    fn end_statement(&mut self) {
        self.batch_statement = BatchStatement::default();
        if !self.statement.is_empty() {
            let statement = std::mem::take(&mut self.statement);
            self.parts.push(ScriptPart::Statement(statement));
        }
    }

    fn push(&mut self, kind: TokenKind, range: Range<usize>) {
        let token = FormatToken {
            kind,
            text: &self.text[range.clone()],
            space_before: &self.text[self.token_end..range.start],
        };
        self.batch_statement.take(&token);
        self.statement.push(token);
        self.token_end = range.end;
    }

    fn pass_landmark(
        &mut self,
        range: Range<usize>,
        kind: SqlLandmarkKind,
    ) -> Result<(), TokenProblem> {
        let text = &self.text[range.clone()];
        match kind {
            SqlLandmarkKind::Delimiter => {
                self.push(TokenKind::Delimiter, range);
                self.end_statement();
            }
            SqlLandmarkKind::StatementStart => {
                let rest = &self.text[range.start..];
                let word_length = rest
                    .find(|character: char| !character.is_ascii_alphabetic())
                    .unwrap_or(rest.len());
                let line = self.text[..range.start].trim_end_matches([' ', '\t']);
                let can_start = line.ends_with('\n') || self.batch_statement.is_control();
                if can_start && !self.batch_statement.goes_on_with(&rest[..word_length]) {
                    self.end_statement();
                }
            }
            SqlLandmarkKind::VersionedCommentStart => {
                self.push(TokenKind::VersionedCommentStart, range);
            }
            SqlLandmarkKind::VersionedCommentEnd => {
                self.push(TokenKind::VersionedCommentEnd, range);
            }
            SqlLandmarkKind::LineComment => {
                let end = range.start + text.trim_end_matches('\r').len();
                self.push(TokenKind::LineComment, range.start..end);
            }
            SqlLandmarkKind::BlockComment => {
                if !is_closed_comment(text, self.flavor) {
                    return Err(unclosed("comment", range.start));
                }
                self.push(TokenKind::BlockComment, range);
            }
            SqlLandmarkKind::BatchEnd | SqlLandmarkKind::ClientLine | SqlLandmarkKind::CopyData => {
                self.end_statement();
                self.token_end = range.end;
                self.parts.push(match kind {
                    SqlLandmarkKind::BatchEnd => ScriptPart::BatchEnd(text.trim_end()),
                    SqlLandmarkKind::ClientLine => ScriptPart::ClientLine(text.trim_end()),
                    _ => ScriptPart::CopyData(text.trim_end_matches('\r')),
                });
            }
        }
        Ok(())
    }

    /// Reads the tokens of a piece of the text that has no landmark in it.
    fn read_tokens(&mut self, piece: Range<usize>) -> Result<(), TokenProblem> {
        let piece_text = &self.text[piece.clone()];
        if piece_text.trim().is_empty() {
            return Ok(());
        }
        let mut tokens = Vec::new();
        let outcome = Tokenizer::new(self.flavor.sqlparser_dialect(), piece_text)
            .tokenize_with_location_into_buf(&mut tokens);
        let mut place = PlaceInText::at_start_of(piece_text);
        for token in tokens {
            let start = piece.start + place.offset;
            place.move_to(token.span.end);
            let end = piece.start + place.offset;
            if start < end {
                self.push_token(&token.token, start..end);
            }
        }
        let read_end = piece.start + place.offset;
        if let Err(error) = outcome {
            return Err(self.problem_at(read_end, error.message));
        }
        Ok(())
    }

    fn push_token(&mut self, token: &Token, range: Range<usize>) {
        let text = &self.text[range.clone()];
        let kind = match token {
            Token::Whitespace(_) => return,
            Token::Word(word) if word.quote_style.is_some() => TokenKind::QuotedName,
            Token::Word(_) => TokenKind::Identifier,
            Token::Number(..) => TokenKind::Number,
            Token::Placeholder(_) => TokenKind::Placeholder,
            Token::Comma => TokenKind::Comma,
            Token::LParen => TokenKind::OpenBracket,
            Token::RParen => TokenKind::CloseBracket,
            Token::Assignment => TokenKind::Operator,
            _ if text.contains(['\'', '"']) || text.starts_with('$') => TokenKind::Text,
            _ if text.chars().all(is_operator_character) => TokenKind::Operator,
            _ => TokenKind::Symbol,
        };
        // sqlparser reads PostgreSQL's `>-` of `id>-1` as one operator, and PostgreSQL as two.
        let sign_start = range.end.saturating_sub(1);
        if kind == TokenKind::Operator
            && text.len() > 1
            && starts_a_sign(
                &text[..text.len() - 1],
                &text[text.len() - 1..],
                self.flavor,
            )
        {
            self.push(kind, range.start..sign_start);
            self.push(kind, sign_start..range.end);
            return;
        }
        if kind == TokenKind::Operator
            && self.token_end == range.start
            && let Some(last) = self.statement.last_mut()
            && last.kind == TokenKind::Operator
            && !starts_a_sign(last.text, text, self.flavor)
        {
            // Characters the tokenizer reads apart can be one operator to the database.
            let start = range.start - last.text.len();
            last.text = &self.text[start..range.end];
            self.token_end = range.end;
            return;
        }
        self.push(kind, range);
    }

    fn problem_at(&self, offset: usize, tokenizer_message: String) -> TokenProblem {
        let rest = &self.text[offset..];
        let word_length = rest
            .find(|character: char| !character.is_ascii_alphanumeric() && character != '_')
            .unwrap_or(rest.len());
        let after_prefix = rest[word_length..].trim_start_matches('&');
        if after_prefix.starts_with('\'')
            || rest.starts_with('$')
            || (rest.starts_with('"') && self.flavor == SqlFlavor::MySql)
        {
            unclosed("string", offset)
        } else if rest.starts_with(['"', '`', '[']) {
            unclosed("quoted name", offset)
        } else {
            TokenProblem {
                offset,
                message: format!("This text cannot be read: {tokenizer_message}"),
            }
        }
    }
}

/// Whether a block comment ends itself: as often as it starts where comments hold others.
fn is_closed_comment(comment: &str, flavor: SqlFlavor) -> bool {
    if !comment.ends_with("*/") || comment.len() < 4 {
        return false;
    }
    if !matches!(flavor, SqlFlavor::SqlServer | SqlFlavor::PostgreSql) {
        return true;
    }
    let bytes = comment.as_bytes();
    let (mut depth, mut cursor) = (0_i64, 0);
    while cursor < bytes.len() {
        if bytes[cursor..].starts_with(b"/*") {
            depth += 1;
            cursor += 2;
        } else if bytes[cursor..].starts_with(b"*/") {
            depth -= 1;
            cursor += 2;
        } else {
            cursor += 1;
        }
    }
    depth == 0
}

fn is_operator_character(character: char) -> bool {
    "=<>!+-*/%|&^~#@?".contains(character)
}

/// Whether `next`, right after `operator`, is a sign or a variable's `@` of the operand and no part
/// of the operator: `a=-1`, `SET x=@y`. PostgreSQL reads all operator characters that stand
/// together as one operator, but for a `-` or `+` after the plain ones.
fn starts_a_sign(operator: &str, next: &str, flavor: SqlFlavor) -> bool {
    if flavor == SqlFlavor::PostgreSql {
        ["=", "<", ">", "<=", ">=", "<>", "*", "/", "+"].contains(&operator)
            && ["-", "+"].contains(&next)
    } else {
        is_binary_operator(operator, flavor) && ["-", "+", "~", "!", "@", "@@"].contains(&next)
    }
}

/// PostgreSQL's operators that compare two values. Its arrows into JSON (`->`, `->>`, `#>`, `#>>`)
/// are not among them: they stay as written.
const POSTGRESQL_COMPARISONS: [&str; 11] = [
    "@>", "<@", "&&", "?|", "?&", "@@", "~", "~*", "!~", "!~*", "<->",
];

/// Whether the text is an operator between two values that the option for spaces is about.
pub fn is_binary_operator(operator: &str, flavor: SqlFlavor) -> bool {
    [
        "=", "<", ">", "<=", ">=", "<>", "!=", "<=>", ":=", "||", "+", "-", "*", "/", "%",
    ]
    .contains(&operator)
        || is_postgresql_comparison(operator, flavor)
}

/// Whether the text is one of [`POSTGRESQL_COMPARISONS`], in PostgreSQL: elsewhere `@@` starts a
/// variable's name. Some also stand before a single value (`~ 1`).
pub fn is_postgresql_comparison(operator: &str, flavor: SqlFlavor) -> bool {
    flavor == SqlFlavor::PostgreSql && POSTGRESQL_COMPARISONS.contains(&operator)
}

/// A place in a text, moved forward by sqlparser's locations.
struct PlaceInText<'text> {
    characters: std::str::Chars<'text>,
    length: usize,
    offset: usize,
    location: Location,
}

impl<'text> PlaceInText<'text> {
    fn at_start_of(text: &'text str) -> Self {
        Self {
            characters: text.chars(),
            length: text.len(),
            offset: 0,
            location: Location { line: 1, column: 1 },
        }
    }

    fn move_to(&mut self, target: Location) {
        while (self.location.line, self.location.column) < (target.line, target.column) {
            let Some(character) = self.characters.next() else {
                break;
            };
            if character == '\n' {
                self.location.line += 1;
                self.location.column = 1;
            } else {
                self.location.column += 1;
            }
        }
        self.offset = self.length - self.characters.as_str().len();
    }
}
