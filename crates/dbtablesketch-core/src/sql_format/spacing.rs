//! Which tokens of a statement have a space between them when they stand on one line. Where the
//! rules say nothing the text's own spaces decide, so tokens that must touch (`t.id`, `N'x'`,
//! `@name`) still do and tokens that must not never start to.

use super::tokens::{FormatToken, TokenKind, is_binary_operator, is_postgresql_comparison};
use super::word_kinds::opens_table_body;
use crate::import::sql::SqlFlavor;
use crate::sqlite_reserved_words::holds_word;

/// Keywords with a space before a bracket; after any other word it can be a call.
const WORDS_WITH_SPACE_BEFORE_BRACKET: &str = "all and any as by check else exists from having in \
    into join key not on or returning select some then union using values when where";

/// For each token, whether a space is before it on one line.
pub fn spaces_before(
    tokens: &[FormatToken<'_>],
    code: &[usize],
    has_spaces_around_operators: bool,
    flavor: SqlFlavor,
) -> Vec<bool> {
    let binary_operators = binary_operators(tokens, code, flavor);
    let table_body = code
        .iter()
        .position(|index| tokens[*index].kind == TokenKind::OpenBracket)
        .filter(|place| opens_table_body(tokens, code, *place))
        .map(|place| code[place]);
    (0..tokens.len())
        .map(|index| {
            if index == 0 {
                return false;
            }
            let (before, token) = (&tokens[index - 1], &tokens[index]);
            let has_space = token.has_space_before();
            if matches!(token.kind, TokenKind::Comma | TokenKind::CloseBracket)
                || (token.kind == TokenKind::Delimiter && token.text == ";")
                || before.kind == TokenKind::OpenBracket && token.kind.is_code()
            {
                return false;
            }
            if before.kind == TokenKind::Comma || table_body == Some(index) {
                return true;
            }
            if binary_operators[index] || binary_operators[index - 1] {
                let other = if binary_operators[index] {
                    before
                } else {
                    token
                };
                return if has_spaces_around_operators {
                    true
                } else {
                    has_space && !can_touch_an_operator(other)
                };
            }
            if token.kind == TokenKind::OpenBracket
                && before.kind == TokenKind::Keyword
                && holds_word(WORDS_WITH_SPACE_BEFORE_BRACKET, before.text)
            {
                return true;
            }
            if before.kind == TokenKind::CloseBracket && token.is_unquoted_word() {
                return true;
            }
            has_space
        })
        .collect()
}

/// For each token, whether it is an operator between two values.
fn binary_operators(tokens: &[FormatToken<'_>], code: &[usize], flavor: SqlFlavor) -> Vec<bool> {
    let mut are_binary = vec![false; tokens.len()];
    for (place, index) in code.iter().enumerate() {
        let token = &tokens[*index];
        if token.kind != TokenKind::Operator
            || !is_binary_operator(token.text, flavor)
            || place == 0
        {
            continue;
        }
        let before = &tokens[code[place - 1]];
        let Some(after) = code.get(place + 1).map(|after| &tokens[*after]) else {
            continue;
        };
        are_binary[*index] = if matches!(token.text, "+" | "-" | "*" | "/" | "%")
            || is_postgresql_comparison(token.text, flavor)
        {
            ends_a_value(before)
                && (token.text != "*"
                    || !matches!(
                        after.kind,
                        TokenKind::Keyword
                            | TokenKind::Comma
                            | TokenKind::CloseBracket
                            | TokenKind::Delimiter
                    ))
        } else {
            !matches!(
                before.kind,
                TokenKind::OpenBracket | TokenKind::Symbol | TokenKind::Operator
            )
        };
    }
    are_binary
}

/// Whether a value can end with the token, so a `-` after it is no sign.
fn ends_a_value(token: &FormatToken<'_>) -> bool {
    match token.kind {
        TokenKind::Identifier
        | TokenKind::FixedWord
        | TokenKind::QuotedName
        | TokenKind::Text
        | TokenKind::Number
        | TokenKind::Placeholder
        | TokenKind::CloseBracket => true,
        TokenKind::Symbol => token.text == "]",
        TokenKind::Keyword => holds_word(
            "end null true false current_date current_time current_timestamp",
            token.text,
        ),
        _ => false,
    }
}

/// Whether the token stays apart from an operator that touches it. Other operator characters
/// would become one operator with it, or a comment.
fn can_touch_an_operator(token: &FormatToken<'_>) -> bool {
    matches!(
        token.kind,
        TokenKind::Identifier
            | TokenKind::FixedWord
            | TokenKind::Keyword
            | TokenKind::DataType
            | TokenKind::Function
            | TokenKind::QuotedName
            | TokenKind::Text
            | TokenKind::Number
            | TokenKind::OpenBracket
            | TokenKind::CloseBracket
    ) && !token.text.starts_with(['@', '#', '$'])
}
