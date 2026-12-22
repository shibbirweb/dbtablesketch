//! Splits a DBML text into tokens. Every character is in exactly one token, so the tokens put
//! together are the text again, whatever it holds. The kinds and their patterns are in
//! `syntax_kind.rs`; the forms that need a search for their end are read here.
//!
//! What a bare name may be follows `@dbml/core`'s lexer (`packages/dbml-parse/src/core/lexer/`
//! `lexer.ts` and `core/utils/chars.ts` in `https://github.com/holistics/dbml` at `15bd5700`,
//! read on 2026-12-23): letters and combining marks of any script, `_` and the digits 0 to 9,
//! also digits first when a letter or `_` follows (`1a`). Two differences: a backslash escapes
//! inside an expression too, since our writer writes `` \` `` there, and a number run into letters
//! or a second dot (`1.5a`, `1.2.3`) is several tokens, which the grammar refuses.

use logos::{Lexer, Logos};

use super::syntax_kind::SyntaxKind;

/// One token: its kind and its part of the source.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Token<'source> {
    /// What the token is.
    pub kind: SyntaxKind,
    /// The token's own text.
    pub text: &'source str,
}

/// A string, quoted name, expression or block comment has no end. The lexer then stands after
/// the text it gave up on, which becomes one `Unterminated` token.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct UnterminatedText;

/// The tokens of `source`, in order and without gaps.
pub fn lex(source: &str) -> Vec<Token<'_>> {
    let mut lexer = SyntaxKind::lexer(source);
    let mut tokens = Vec::new();
    while let Some(read_kind) = lexer.next() {
        tokens.push(Token {
            kind: read_kind.unwrap_or(SyntaxKind::Unterminated),
            text: lexer.slice(),
        });
    }
    tokens
}

/// How far a quoted form may reach for its closing quote, and how much of the text is given up
/// when there is none.
#[derive(Clone, Copy)]
enum Reach {
    Line,
    Text,
}

pub(super) fn read_line_comment(lexer: &mut Lexer<'_, SyntaxKind>) {
    lexer.bump(rest_of_line_length(lexer.remainder()));
}

pub(super) fn read_block_comment(
    lexer: &mut Lexer<'_, SyntaxKind>,
) -> Result<(), UnterminatedText> {
    let closing = "*/";
    match lexer.remainder().find(closing) {
        Some(comment_length) => {
            lexer.bump(comment_length + closing.len());
            Ok(())
        }
        None => {
            lexer.bump(lexer.remainder().len());
            Err(UnterminatedText)
        }
    }
}

pub(super) fn read_quoted_identifier(
    lexer: &mut Lexer<'_, SyntaxKind>,
) -> Result<(), UnterminatedText> {
    read_quoted(lexer, "\"", Reach::Line)
}

pub(super) fn read_single_quoted_string(
    lexer: &mut Lexer<'_, SyntaxKind>,
) -> Result<(), UnterminatedText> {
    read_quoted(lexer, "'", Reach::Line)
}

pub(super) fn read_multi_line_string(
    lexer: &mut Lexer<'_, SyntaxKind>,
) -> Result<(), UnterminatedText> {
    read_quoted(lexer, "'''", Reach::Text)
}

pub(super) fn read_expression(lexer: &mut Lexer<'_, SyntaxKind>) -> Result<(), UnterminatedText> {
    read_quoted(lexer, "`", Reach::Text)
}

/// Moves past the closing quote, or past everything within reach when there is none.
fn read_quoted(
    lexer: &mut Lexer<'_, SyntaxKind>,
    closing: &str,
    reach: Reach,
) -> Result<(), UnterminatedText> {
    let remainder = lexer.remainder();
    if let Some(length) = length_through_closing(remainder, closing, reach) {
        lexer.bump(length);
        return Ok(());
    }
    lexer.bump(match reach {
        Reach::Line => rest_of_line_length(remainder),
        Reach::Text => remainder.len(),
    });
    Err(UnterminatedText)
}

/// The length of `text` up to and with its first `closing` that no backslash escapes. An escaped
/// line end continues the line, as in `@dbml/core`.
fn length_through_closing(text: &str, closing: &str, reach: Reach) -> Option<usize> {
    let mut rest = text;
    loop {
        if let Some(after_closing) = rest.strip_prefix(closing) {
            return Some(text.len() - after_closing.len());
        }
        let mut characters = rest.chars();
        match (characters.next()?, reach) {
            ('\\', _) => {
                let is_carriage_return = characters.next()? == '\r';
                if is_carriage_return && characters.as_str().starts_with('\n') {
                    characters.next();
                }
            }
            ('\n', Reach::Line) => return None,
            _ => {}
        }
        rest = characters.as_str();
    }
}

/// The length of `text` up to its first line end, without the carriage return of a Windows one.
fn rest_of_line_length(text: &str) -> usize {
    match text.split_once('\n') {
        Some((line, _)) => line.strip_suffix('\r').unwrap_or(line).len(),
        None => text.len(),
    }
}
