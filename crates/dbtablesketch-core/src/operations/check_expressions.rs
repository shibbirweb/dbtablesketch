//! The column names in a check's expression (CO-20.6; `check-expressions.ts` in the TypeScript
//! core): they follow a renamed column, and one the table does not have is a warning. The
//! expression is a person's text in their database's SQL, so a small reader finds its names and
//! leaves strings, comments, functions, types and keywords alone. When in doubt a word is no
//! column: it is neither changed nor listed.

use super::OperationContext;
use crate::dialect_conversion::values_check::needs_quotes;
use crate::model::{Check, Dialect, Table};
use crate::mysql_reserved_words::{
    MARIADB_RESERVED_WORDS, MYSQL_AND_MARIADB_RESERVED_WORDS, MYSQL_RESERVED_WORDS,
};
use crate::postgresql_names::{is_postgresql_reserved_word, quote_postgresql_name};
use crate::sqlite_reserved_words::{WORDS_NEEDING_QUOTES, holds_word};
use crate::sqlserver_reserved_words::SQLSERVER_RESERVED_WORDS;
use crate::type_catalog::find_catalog_type;

/// Operators some dialects do not reserve; a bare one is never read as a column.
const OPERATOR_WORDS: &str = "between escape glob ilike like regexp rlike similar";

/// Words with a meaning of their own in some expressions that are column names in others: they
/// follow a rename and are never listed as unknown.
const WORDS_WITH_TWO_MEANINGS: &str = "any at binary default div exists false interval match mod \
    nfc nfd nfkc nfkd oid overlaps rowid _rowid_ signed tableoid true unknown user value xor zone";

fn is_mysql_family(dialect: Dialect) -> bool {
    matches!(dialect, Dialect::Mysql | Dialect::Mariadb)
}

/// Functions whose first argument is a type or a part of a date (`EXTRACT(year FROM born_on)`).
fn functions_with_a_word_first(dialect: Dialect) -> &'static str {
    match dialect {
        Dialect::Postgresql => "extract",
        Dialect::Mysql | Dialect::Mariadb => "extract get_format timestampadd timestampdiff",
        Dialect::Sqlserver => {
            "convert date_bucket dateadd datediff datediff_big datename datepart datetrunc \
             try_convert"
        }
        Dialect::Sqlite => "",
    }
}

fn is_keyword(dialect: Dialect, word: &str) -> bool {
    let is_reserved = match dialect {
        Dialect::Postgresql => is_postgresql_reserved_word(word),
        Dialect::Mysql => {
            holds_word(MYSQL_AND_MARIADB_RESERVED_WORDS, word)
                || holds_word(MYSQL_RESERVED_WORDS, word)
        }
        Dialect::Mariadb => {
            holds_word(MYSQL_AND_MARIADB_RESERVED_WORDS, word)
                || holds_word(MARIADB_RESERVED_WORDS, word)
        }
        Dialect::Sqlite => holds_word(WORDS_NEEDING_QUOTES, word),
        Dialect::Sqlserver => holds_word(SQLSERVER_RESERVED_WORDS, word),
    };
    is_reserved || holds_word(OPERATOR_WORDS, word)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TokenKind {
    /// A bare name or a keyword.
    Word,
    /// A name in the dialect's quotes.
    QuotedName,
    Text,
    Number,
    Symbol,
}

#[derive(Debug, Clone, Copy)]
struct Token<'text> {
    kind: TokenKind,
    start: usize,
    written: &'text str,
}

impl Token<'_> {
    fn is_symbol(&self, symbol: &str) -> bool {
        self.kind == TokenKind::Symbol && self.written == symbol
    }

    fn is_word_of(&self, words: &str) -> bool {
        self.kind == TokenKind::Word && holds_word(words, self.written)
    }

    /// The name it stands for, without its quotes.
    fn name(&self) -> String {
        if self.kind != TokenKind::QuotedName {
            return self.written.to_string();
        }
        let (opening, inner) = self.written.split_at(1);
        let closing = if opening == "[" { "]" } else { opening };
        inner
            .strip_suffix(closing)
            .unwrap_or(inner)
            .replace(&closing.repeat(2), closing)
    }
}

fn is_name_start(letter: char) -> bool {
    letter.is_ascii_alphabetic() || letter == '_' || !letter.is_ascii()
}

fn is_name_letter(dialect: Dialect, letter: char) -> bool {
    is_name_start(letter)
        || letter.is_ascii_digit()
        || letter == '$'
        || (dialect == Dialect::Sqlserver && matches!(letter, '@' | '#'))
}

/// How long the start of `text` is whose letters after the first `skipped` bytes pass.
fn length_while(text: &str, skipped: usize, passes: impl Fn(char) -> bool) -> usize {
    text[skipped..]
        .find(|letter| !passes(letter))
        .map_or(text.len(), |length| skipped + length)
}

/// The length of the quoted text at the start of `text`: up to its `closing` quote, where two of
/// them, or one after a backslash, stand for the quote itself. Without an end it is all of it.
fn quoted_length(text: &str, closing: char, has_backslashes: bool) -> usize {
    let mut letters = text.char_indices().skip(1).peekable();
    while let Some((position, letter)) = letters.next() {
        if letter == '\\' && has_backslashes {
            letters.next();
        } else if letter == closing && letters.next_if(|(_, next)| *next == closing).is_none() {
            return position + closing.len_utf8();
        }
    }
    text.len()
}

/// The length of the comment at the start of `text`, or none.
fn comment_length(dialect: Dialect, text: &str) -> Option<usize> {
    // MySQL reads `5--3` as 5 minus -3, so its comment needs a blank after the dashes.
    let is_dash_comment = text.strip_prefix("--").is_some_and(|rest| {
        !is_mysql_family(dialect) || rest.is_empty() || rest.starts_with([' ', '\t', '\r', '\n'])
    });
    if is_dash_comment || (is_mysql_family(dialect) && text.starts_with('#')) {
        return Some(length_while(text, 0, |letter| letter != '\n'));
    }
    let inner = text.strip_prefix("/*")?;
    Some(inner.find("*/").map_or(text.len(), |length| length + 4))
}

/// The length of the PostgreSQL text in dollar quotes (`$tag$...$tag$`) at the start of `text`.
fn dollar_text_length(text: &str) -> Option<usize> {
    let tag_length = length_while(text, 1, |letter| {
        is_name_start(letter) || letter.is_ascii_digit()
    });
    let is_tag = !text[1..].starts_with(|letter: char| letter.is_ascii_digit())
        && text[tag_length..].starts_with('$');
    is_tag.then(|| {
        let (tag, inner) = text.split_at(tag_length + 1);
        inner
            .find(tag)
            .map_or(text.len(), |length| length + 2 * tag.len())
    })
}

/// The kind and length of the token at the start of `text`, which is no blank and no comment.
fn read_token(
    dialect: Dialect,
    text: &str,
    first_letter: char,
    follows_escape_mark: bool,
) -> (TokenKind, usize) {
    let is_postgresql = dialect == Dialect::Postgresql;
    match first_letter {
        '\'' => {
            let has_backslashes = is_mysql_family(dialect) || follows_escape_mark;
            (TokenKind::Text, quoted_length(text, '\'', has_backslashes))
        }
        '"' if is_mysql_family(dialect) => (TokenKind::Text, quoted_length(text, '"', true)),
        '"' => (TokenKind::QuotedName, quoted_length(text, '"', false)),
        '`' if is_mysql_family(dialect) || dialect == Dialect::Sqlite => {
            (TokenKind::QuotedName, quoted_length(text, '`', false))
        }
        // SQLite's brackets end at the first `]`.
        '[' if dialect == Dialect::Sqlite => (
            TokenKind::QuotedName,
            text.find(']').map_or(text.len(), |position| position + 1),
        ),
        '[' if dialect == Dialect::Sqlserver => {
            (TokenKind::QuotedName, quoted_length(text, ']', false))
        }
        '$' if is_postgresql => match dollar_text_length(text) {
            Some(length) => (TokenKind::Text, length),
            None => (TokenKind::Symbol, 1),
        },
        // A variable or a temporary object, never a column.
        '@' | '#' | '$' if !is_postgresql => {
            let length = length_while(text, 1, |letter| {
                letter == '@' || is_name_letter(dialect, letter)
            });
            (TokenKind::Symbol, length)
        }
        _ if is_name_start(first_letter) => {
            let length = length_while(text, 0, |letter| is_name_letter(dialect, letter));
            (TokenKind::Word, length)
        }
        _ if first_letter.is_ascii_digit() => {
            let length = length_while(text, 0, |letter| {
                is_name_start(letter) || letter.is_ascii_digit() || letter == '.'
            });
            (TokenKind::Number, length)
        }
        _ => (TokenKind::Symbol, first_letter.len_utf8()),
    }
}

fn read_tokens(dialect: Dialect, expression: &str) -> Vec<Token<'_>> {
    let mut tokens: Vec<Token<'_>> = Vec::new();
    let mut start = 0;
    while let Some(first_letter) = expression[start..].chars().next() {
        let text = &expression[start..];
        if first_letter.is_ascii_whitespace() {
            start += 1;
            continue;
        }
        if let Some(length) = comment_length(dialect, text) {
            start += length;
            continue;
        }
        // PostgreSQL's `E'...'`, whose text has backslashes.
        let follows_escape_mark = dialect == Dialect::Postgresql
            && tokens
                .last()
                .is_some_and(|last| last.is_word_of("e") && last.start + 1 == start);
        let (kind, length) = read_token(dialect, text, first_letter, follows_escape_mark);
        tokens.push(Token {
            kind,
            start,
            written: &text[..length],
        });
        start += length;
    }
    tokens
}

/// Whether the token names `name`: PostgreSQL compares a name in quotes letter by letter, and
/// every other name is compared without letter case.
fn is_name_of(dialect: Dialect, token: &Token<'_>, name: &str) -> bool {
    let written_name = token.name();
    if dialect == Dialect::Postgresql && token.kind == TokenKind::QuotedName {
        written_name == name
    } else {
        written_name.to_lowercase() == name.to_lowercase()
    }
}

/// A name in an expression that can be a column's.
struct ColumnName<'text> {
    token: Token<'text>,
    /// Whether nothing but a column can stand there.
    is_certain: bool,
}

/// What the reader knows of an expression.
struct CheckReader<'text> {
    dialect: Dialect,
    table_name: &'text str,
    tokens: Vec<Token<'text>>,
}

impl<'text> CheckReader<'text> {
    fn new(dialect: Dialect, table_name: &'text str, expression: &'text str) -> Self {
        Self {
            dialect,
            table_name,
            tokens: read_tokens(dialect, expression),
        }
    }

    /// The token `distance` places before the one at `position`.
    fn before(&self, position: usize, distance: usize) -> Option<&Token<'text>> {
        self.tokens.get(position.checked_sub(distance)?)
    }

    /// Whether the token is a word of the language, which a column's name can stand beside.
    fn is_language_word(&self, token: &Token<'_>) -> bool {
        token.kind == TokenKind::Word
            && (is_keyword(self.dialect, token.written)
                || holds_word(WORDS_WITH_TWO_MEANINGS, token.written))
    }

    /// Whether a type or a part of a date stands at `position`, not a column.
    fn is_after_type_mark(&self, position: usize) -> bool {
        let Some(previous) = self.before(position, 1) else {
            return false;
        };
        let before_previous = self.before(position, 2);
        previous.is_word_of("as collate using")
            || (previous.is_symbol(":")
                && before_previous.is_some_and(|token| token.is_symbol(":")))
            || (previous.is_symbol("(")
                && before_previous.is_some_and(|token| {
                    token.is_word_of(functions_with_a_word_first(self.dialect))
                }))
    }

    /// Whether what follows the name says it is a function, a table, a type before its text, the
    /// name of an argument or a part of `time zone`.
    fn is_before_other_mark(&self, position: usize) -> bool {
        let Some(next) = self.tokens.get(position + 1) else {
            return false;
        };
        let is_argument_name = next.is_symbol("=")
            && self
                .tokens
                .get(position + 2)
                .is_some_and(|token| token.is_symbol(">") && token.start == next.start + 1);
        next.kind == TokenKind::Text
            || next.is_symbol("(")
            || next.is_symbol(".")
            || next.is_word_of("zone")
            || is_argument_name
    }

    /// Whether only a column can be the bare name at `position`.
    fn is_certain_word(&self, position: usize) -> bool {
        let token = &self.tokens[position];
        let is_after_operand_place = self.before(position, 1).is_none_or(|previous| {
            // `IS JSON`, `IS NOT UNKNOWN`: what follows is no operand.
            let is_test = previous.is_word_of("is")
                || (previous.is_word_of("not")
                    && self
                        .before(position, 2)
                        .is_some_and(|token| token.is_word_of("is")));
            !previous.is_symbol(")") && !previous.is_symbol("]") && !is_test
        });
        let is_before_operator = self
            .tokens
            .get(position + 1)
            .is_none_or(|next| next.kind == TokenKind::Symbol || self.is_language_word(next));
        is_after_operand_place
            && is_before_operator
            && !holds_word(WORDS_WITH_TWO_MEANINGS, token.written)
            && !is_name_of(self.dialect, token, self.table_name)
            && find_catalog_type(self.dialect, token.written).is_none()
    }

    /// The column name at `position`, or none when something else stands there.
    fn column_name_at(&self, position: usize) -> Option<ColumnName<'text>> {
        let token = self.tokens[position];
        let is_quoted = token.kind == TokenKind::QuotedName;
        if !(is_quoted || token.kind == TokenKind::Word) || self.is_before_other_mark(position) {
            return None;
        }
        let previous = self.before(position, 1);
        if previous.is_some_and(|previous| previous.is_symbol(".")) {
            let is_in_own_table = self.before(position, 2).is_some_and(|qualifier| {
                matches!(qualifier.kind, TokenKind::Word | TokenKind::QuotedName)
                    && is_name_of(self.dialect, qualifier, self.table_name)
            });
            return is_in_own_table.then_some(ColumnName {
                token,
                is_certain: true,
            });
        }
        // Two names side by side are one type (`double precision`) or a unit (`INTERVAL 1 DAY`).
        let is_second_word = previous.is_some_and(|previous| {
            previous.kind != TokenKind::Symbol && !self.is_language_word(previous)
        });
        if is_second_word
            || self.is_after_type_mark(position)
            || (!is_quoted && is_keyword(self.dialect, token.written))
        {
            return None;
        }
        let is_certain = if is_quoted {
            // SQLite reads an unknown name in double quotes as text.
            self.dialect != Dialect::Sqlite || !token.written.starts_with('"')
        } else {
            self.is_certain_word(position)
        };
        Some(ColumnName { token, is_certain })
    }

    fn column_names(&self) -> impl Iterator<Item = ColumnName<'text>> {
        (0..self.tokens.len()).filter_map(|position| self.column_name_at(position))
    }
}

/// The name in these opening quotes.
fn name_in_quotes(dialect: Dialect, name: &str, opening: &str) -> String {
    match opening {
        // SQLite has no way to write `]` in brackets.
        "[" if dialect == Dialect::Sqlite && name.contains(']') => {
            name_in_quotes(dialect, name, "\"")
        }
        "[" => format!("[{}]", name.replace(']', "]]")),
        quote => format!("{quote}{}{quote}", name.replace(quote, &quote.repeat(2))),
    }
}

/// The name in the quotes of the one it replaces, or bare where the dialect reads it bare.
fn write_like(dialect: Dialect, replaced: &Token<'_>, name: &str) -> String {
    if replaced.kind == TokenKind::QuotedName {
        return name_in_quotes(dialect, name, &replaced.written[..1]);
    }
    let (words_needing_quotes, opening): (&[&str], &str) = match dialect {
        Dialect::Postgresql => return quote_postgresql_name(name),
        // Either one's words, since the check outlives a change from one to the other.
        Dialect::Mysql | Dialect::Mariadb => (
            &[
                MYSQL_AND_MARIADB_RESERVED_WORDS,
                MYSQL_RESERVED_WORDS,
                MARIADB_RESERVED_WORDS,
            ],
            "`",
        ),
        Dialect::Sqlite => (&[WORDS_NEEDING_QUOTES], "\""),
        Dialect::Sqlserver => (&[SQLSERVER_RESERVED_WORDS], "["),
    };
    if words_needing_quotes
        .iter()
        .any(|words| needs_quotes(name, words))
    {
        name_in_quotes(dialect, name, opening)
    } else {
        name.to_string()
    }
}

/// The expression with the column's new name, or none when it does not name the column
/// (`checkWithRenamedColumn`).
pub(crate) fn check_with_renamed_column(
    dialect: Dialect,
    table_name: &str,
    expression: &str,
    before: &str,
    after: &str,
) -> Option<String> {
    let mut renamed = String::new();
    let mut copied_to = 0;
    for ColumnName { token, .. } in CheckReader::new(dialect, table_name, expression).column_names()
    {
        if is_name_of(dialect, &token, before) {
            renamed.push_str(&expression[copied_to..token.start]);
            renamed.push_str(&write_like(dialect, &token, after));
            copied_to = token.start + token.written.len();
        }
    }
    renamed.push_str(&expression[copied_to..]);
    (renamed != expression).then_some(renamed)
}

/// The names in the expression that can only be columns and are none of the table's, each once
/// (`unknownColumnNames`).
pub(crate) fn unknown_column_names(
    dialect: Dialect,
    table: &Table,
    expression: &str,
) -> Vec<String> {
    let mut unknown_names: Vec<String> = Vec::new();
    for ColumnName { token, is_certain } in
        CheckReader::new(dialect, &table.name, expression).column_names()
    {
        let is_unknown = is_certain
            && !table
                .columns
                .iter()
                .any(|column| is_name_of(dialect, &token, &column.name));
        let name = token.name();
        if is_unknown && !unknown_names.contains(&name) {
            unknown_names.push(name);
        }
    }
    unknown_names
}

/// Writes a column's new name in the checks of its table and of the table's columns
/// (`renameColumnInChecks`). A name another column has too still names that one and is kept.
pub(crate) fn rename_column_in_checks(
    context: &mut OperationContext<'_>,
    table_position: usize,
    column_position: usize,
    before: &str,
) {
    let table = &context.document.schema.tables[table_position];
    let after = &table.columns[column_position].name;
    let is_shared_name = table.columns.iter().enumerate().any(|(position, column)| {
        position != column_position && column.name.to_lowercase() == before.to_lowercase()
    });
    if before == after || after.trim().is_empty() || is_shared_name {
        return;
    }
    let dialect = context.document.dialect;
    let renamed_check = |check: &Check| {
        check_with_renamed_column(dialect, &table.name, &check.expression, before, after)
    };
    // The place of each check, its column's or none for the table's own, with its new text.
    let mut new_expressions = Vec::new();
    let owners = table
        .columns
        .iter()
        .enumerate()
        .map(|(position, column)| (Some(position), &column.id, &column.checks))
        .chain(std::iter::once((None, &table.id, &table.checks)));
    for (owner_position, owner_id, checks) in owners {
        for (check_position, check) in checks.iter().enumerate() {
            if let Some(expression) = renamed_check(check) {
                context.change.touch([check.id.as_str(), owner_id.as_str()]);
                new_expressions.push((owner_position, check_position, expression));
            }
        }
    }
    for (owner_position, check_position, expression) in new_expressions {
        context.recorder.replace(
            context.document,
            move |document| {
                let table = &mut document.schema.tables[table_position];
                let checks = match owner_position {
                    Some(position) => &mut table.columns[position].checks,
                    None => &mut table.checks,
                };
                &mut checks[check_position].expression
            },
            expression,
        );
    }
}
