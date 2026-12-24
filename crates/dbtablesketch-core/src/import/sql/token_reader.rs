//! Reads the tokens of one statement (or of one part of it) front to back, as the TypeScript
//! importer's `TokenReader` does: keywords, names, parenthesized lists and expressions as
//! written (decision D8). The tokens are sqlparser's; each is seen as one of the TypeScript
//! scanner's kinds (word, quoted name, string, number, symbol), so the statement kinds read
//! them with the same rules.

use std::borrow::Cow;

use sqlparser::tokenizer::{Token, TokenWithSpan};

use super::SqlFlavor;
use super::source_text::SourceText;

/// A name as written, with its schema (`public.users`), or `None` when it has none.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QualifiedName {
    /// The schema part, if written.
    pub schema: Option<String>,
    /// The name itself.
    pub name: String,
}

/// The TypeScript scanner's token kinds.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenKind {
    /// A bare word: a keyword or an unquoted identifier.
    Word,
    /// A quoted identifier; in MySQL and SQLite a double-quoted text may also be a string.
    Quoted,
    /// A string literal.
    String,
    /// A number.
    Number,
    /// Anything else.
    Symbol,
}

/// The kind of a token, as the TypeScript scanner would have read it.
pub fn kind_of(token: &Token) -> TokenKind {
    match token {
        Token::Word(word) if word.quote_style.is_none() => TokenKind::Word,
        Token::Word(_) | Token::DoubleQuotedString(_) => TokenKind::Quoted,
        Token::Number(..) => TokenKind::Number,
        Token::SingleQuotedString(_)
        | Token::DollarQuotedString(_)
        | Token::NationalStringLiteral(_)
        | Token::EscapedStringLiteral(_)
        | Token::HexStringLiteral(_)
        | Token::SingleQuotedByteStringLiteral(_)
        | Token::UnicodeStringLiteral(_) => TokenKind::String,
        _ => TokenKind::Symbol,
    }
}

/// The quote of a quoted name (`` ` ``, `"` or `[`), or the prefix of a string (`$`, `n`, `e`, `x`,
/// `b`); empty otherwise.
pub fn quote_of(token: &Token) -> &'static str {
    match token {
        Token::Word(word) => match word.quote_style {
            Some('`') => "`",
            Some('"') => "\"",
            Some('[') => "[",
            Some(_) => "?",
            None => "",
        },
        Token::DoubleQuotedString(_) => "\"",
        Token::DollarQuotedString(_) => "$",
        Token::NationalStringLiteral(_) => "n",
        Token::EscapedStringLiteral(_) => "e",
        Token::HexStringLiteral(_) => "x",
        Token::SingleQuotedByteStringLiteral(_) => "b",
        _ => "",
    }
}

/// A token's value: unquoted and unescaped for names and strings, the text itself otherwise.
pub fn value_of(token: &Token) -> Cow<'_, str> {
    match token {
        Token::Word(word) => Cow::Borrowed(&word.value),
        Token::Number(number, _) => Cow::Borrowed(number),
        Token::DollarQuotedString(dollar_quoted) => Cow::Borrowed(&dollar_quoted.value),
        Token::SingleQuotedString(text)
        | Token::DoubleQuotedString(text)
        | Token::NationalStringLiteral(text)
        | Token::EscapedStringLiteral(text)
        | Token::HexStringLiteral(text)
        | Token::SingleQuotedByteStringLiteral(text)
        | Token::UnicodeStringLiteral(text) => Cow::Borrowed(text),
        other => Cow::Owned(other.to_string()),
    }
}

/// Whether the token is this symbol, such as `(` or `::`.
pub fn is_symbol_token(token: &Token, symbol: &str) -> bool {
    match (token, symbol) {
        (Token::LParen, "(")
        | (Token::RParen, ")")
        | (Token::LBracket, "[")
        | (Token::RBracket, "]")
        | (Token::Comma, ",")
        | (Token::Period, ".")
        | (Token::DoubleColon, "::")
        | (Token::Eq, "=")
        | (Token::Minus, "-")
        | (Token::Plus, "+") => true,
        _ => kind_of(token) == TokenKind::Symbol && token.to_string() == symbol,
    }
}

/// Whether the token is this keyword (an unquoted word), ignoring case.
pub fn is_word_token(token: &Token, word: &str) -> bool {
    matches!(token, Token::Word(written) if written.quote_style.is_none() && written.value.eq_ignore_ascii_case(word))
}

/// Whether the token's value is this text, ignoring case (`value.toUpperCase() === word`).
pub fn has_value(token: &Token, word: &str) -> bool {
    value_of(token).eq_ignore_ascii_case(word)
}

fn opens_group(token: &Token) -> bool {
    matches!(token, Token::LParen | Token::LBracket)
}

fn closes_group(token: &Token) -> bool {
    matches!(token, Token::RParen | Token::RBracket)
}

/// Reads tokens front to back.
#[derive(Clone)]
pub struct TokenReader<'tokens, 'text> {
    /// The tokens read.
    pub tokens: &'tokens [TokenWithSpan],
    position: usize,
    /// The rules names are read with.
    pub flavor: SqlFlavor,
    source: SourceText<'text>,
}

impl<'tokens, 'text> TokenReader<'tokens, 'text> {
    /// A reader at the first token.
    pub fn new(
        tokens: &'tokens [TokenWithSpan],
        flavor: SqlFlavor,
        source: SourceText<'text>,
    ) -> Self {
        Self {
            tokens,
            position: 0,
            flavor,
            source,
        }
    }

    /// Whether every token is read.
    pub fn is_at_end(&self) -> bool {
        self.position >= self.tokens.len()
    }

    /// The line of the next token (or of the last one at the end).
    pub fn line(&self) -> u64 {
        self.tokens
            .get(self.position)
            .or(self.tokens.last())
            .map_or(0, |token| token.span.start.line)
    }

    /// The token `offset` places ahead.
    pub fn peek(&self, offset: usize) -> Option<&'tokens TokenWithSpan> {
        self.tokens.get(self.position + offset)
    }

    /// Takes the next token.
    pub fn next_token(&mut self) -> Option<&'tokens TokenWithSpan> {
        let token = self.tokens.get(self.position);
        self.position += 1;
        token
    }

    /// The next token's value, taking it.
    pub fn next_value(&mut self) -> Option<Cow<'tokens, str>> {
        self.next_token().map(|token| value_of(&token.token))
    }

    /// Whether the tokens from here are these keywords, ignoring case.
    pub fn is_word(&self, words: &[&str]) -> bool {
        words.iter().enumerate().all(|(offset, word)| {
            self.peek(offset)
                .is_some_and(|token| is_word_token(&token.token, word))
        })
    }

    /// Whether the next token is one of these keywords.
    pub fn is_any_word(&self, words: &[&str]) -> bool {
        self.peek(0)
            .is_some_and(|token| words.iter().any(|word| is_word_token(&token.token, word)))
    }

    /// Takes the keywords when they come next; returns whether it did.
    pub fn accept_words(&mut self, words: &[&str]) -> bool {
        if !self.is_word(words) {
            return false;
        }
        self.position += words.len();
        true
    }

    /// Whether the next token is this symbol.
    pub fn is_symbol(&self, symbol: &str) -> bool {
        self.peek(0)
            .is_some_and(|token| is_symbol_token(&token.token, symbol))
    }

    /// Takes the symbol when it comes next.
    pub fn accept_symbol(&mut self, symbol: &str) -> bool {
        if !self.is_symbol(symbol) {
            return false;
        }
        self.position += 1;
        true
    }

    /// Whether the token before the next one is this keyword.
    pub fn follows_word(&self, word: &str) -> bool {
        self.position
            .checked_sub(1)
            .and_then(|previous| self.tokens.get(previous))
            .is_some_and(|token| is_word_token(&token.token, word))
    }

    /// Whether the next token can be a name: a word or a quoted identifier.
    pub fn is_name(&self) -> bool {
        self.peek(0).is_some_and(|token| {
            matches!(kind_of(&token.token), TokenKind::Word | TokenKind::Quoted)
        })
    }

    /// Reads one identifier. PostgreSQL folds unquoted names to lower case; quoted names and
    /// the names of the other flavors are kept as written.
    pub fn read_name(&mut self) -> Option<String> {
        if !self.is_name() {
            return None;
        }
        let token = self.next_token()?;
        let value = value_of(&token.token);
        if kind_of(&token.token) == TokenKind::Quoted || self.flavor != SqlFlavor::PostgreSql {
            return Some(value.into_owned());
        }
        Some(value.to_lowercase())
    }

    /// Whether the token `distance` places before the next one is a quoted name.
    pub fn is_quoted_before(&self, distance: usize) -> bool {
        self.position
            .checked_sub(distance)
            .and_then(|position| self.tokens.get(position))
            .is_some_and(|token| kind_of(&token.token) == TokenKind::Quoted)
    }

    /// Reads a dotted name (`schema.table.column`) as its parts; empty when none comes next.
    pub fn read_name_parts(&mut self) -> Vec<String> {
        let Some(first) = self.read_name() else {
            return Vec::new();
        };
        let mut parts = vec![first];
        while self.is_symbol(".")
            && self.peek(1).is_some_and(|token| {
                matches!(kind_of(&token.token), TokenKind::Word | TokenKind::Quoted)
            })
        {
            self.position += 1;
            if let Some(part) = self.read_name() {
                parts.push(part);
            }
        }
        parts
    }

    /// Reads `name`, `schema.name` or `database.schema.name` (the last two parts are kept).
    pub fn read_qualified_name(&mut self) -> Option<QualifiedName> {
        let mut parts = self.read_name_parts();
        let name = parts.pop()?;
        Some(QualifiedName {
            schema: parts.pop(),
            name,
        })
    }

    /// Whether the token is a string literal here (a double-quoted text too, where the flavor
    /// has such strings).
    pub fn is_string_token(&self, token: &Token) -> bool {
        kind_of(token) == TokenKind::String
            || (kind_of(token) == TokenKind::Quoted
                && quote_of(token) == "\""
                && self.flavor.reads_double_quoted_strings())
    }

    /// Reads a string literal; `None` when there is none.
    pub fn read_string(&mut self) -> Option<String> {
        let token = self.peek(0)?;
        if !self.is_string_token(&token.token) {
            return None;
        }
        self.position += 1;
        Some(value_of(&token.token).into_owned())
    }

    /// Reads a parenthesized group and returns the tokens inside it, or `None` when the next
    /// token is not `(`. A group left open takes the rest of the tokens.
    pub fn read_parenthesized(&mut self) -> Option<&'tokens [TokenWithSpan]> {
        if !self.is_symbol("(") {
            return None;
        }
        let start = self.position + 1;
        let mut depth = 0_i64;
        while let Some(token) = self.next_token() {
            if opens_group(&token.token) {
                depth += 1;
            } else if closes_group(&token.token) {
                depth -= 1;
                if depth == 0 {
                    return Some(&self.tokens[start..self.position - 1]);
                }
            }
        }
        Some(&self.tokens[start.min(self.tokens.len())..])
    }

    /// Skips one token, or a whole `(...)` or `[...]` group when it starts one.
    pub fn skip_one(&mut self) {
        if self.read_parenthesized().is_some() {
            return;
        }
        if self.is_symbol("[") {
            let mut depth = 0_i64;
            while let Some(token) = self.next_token() {
                if matches!(token.token, Token::LBracket) {
                    depth += 1;
                } else if matches!(token.token, Token::RBracket) {
                    depth -= 1;
                    if depth == 0 {
                        return;
                    }
                }
            }
            return;
        }
        self.position += 1;
    }

    /// The tokens from here to the end.
    pub fn rest(&mut self) -> &'tokens [TokenWithSpan] {
        let rest = &self.tokens[self.position.min(self.tokens.len())..];
        self.position = self.tokens.len();
        rest
    }

    /// Reads tokens up to (not including) the first top-level token `is_end` accepts, keeping
    /// parenthesized groups whole.
    pub fn read_until(
        &mut self,
        is_end: impl Fn(&TokenReader<'tokens, 'text>) -> bool,
    ) -> &'tokens [TokenWithSpan] {
        let start = self.position;
        while !self.is_at_end() && !is_end(self) {
            self.skip_one();
        }
        &self.tokens[start..self.position.min(self.tokens.len())]
    }

    /// Like [`Self::read_until`], but the first token (or group) is always taken.
    pub fn read_expression(
        &mut self,
        is_end: impl Fn(&TokenReader<'tokens, 'text>) -> bool,
    ) -> &'tokens [TokenWithSpan] {
        let start = self.position;
        if !self.is_at_end() {
            self.skip_one();
        }
        while !self.is_at_end() && !is_end(self) {
            self.skip_one();
        }
        &self.tokens[start..self.position.min(self.tokens.len())]
    }

    /// Whether the token before the next one is this symbol.
    pub fn follows_symbol(&self, symbol: &str) -> bool {
        self.position
            .checked_sub(1)
            .and_then(|previous| self.tokens.get(previous))
            .is_some_and(|token| is_symbol_token(&token.token, symbol))
    }

    /// Another reader over some of these tokens.
    pub fn reader_for(&self, tokens: &'tokens [TokenWithSpan]) -> TokenReader<'tokens, 'text> {
        TokenReader::new(tokens, self.flavor, self.source)
    }

    /// The source text the tokens cover, as written.
    pub fn text_of(&self, tokens: &[TokenWithSpan]) -> String {
        self.source.text_of(tokens).to_string()
    }

    /// The summary of a skipped statement made of these tokens.
    pub fn statement_summary(&self) -> String {
        self.source.statement_summary(self.tokens)
    }
}

/// Splits tokens at top-level commas (commas inside parentheses stay); empty parts are dropped.
pub fn split_at_commas(tokens: &[TokenWithSpan]) -> Vec<&[TokenWithSpan]> {
    let mut parts = Vec::new();
    let mut part_start = 0;
    let mut depth = 0_i64;
    for (index, token) in tokens.iter().enumerate() {
        if opens_group(&token.token) {
            depth += 1;
        } else if closes_group(&token.token) {
            depth -= 1;
        } else if matches!(token.token, Token::Comma) && depth == 0 {
            parts.push(&tokens[part_start..index]);
            part_start = index + 1;
        }
    }
    parts.push(&tokens[part_start..]);
    parts.retain(|part| !part.is_empty());
    parts
}
