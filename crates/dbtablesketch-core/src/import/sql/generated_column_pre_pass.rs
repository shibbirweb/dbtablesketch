//! A second gap in sqlparser worked around before parsing (decision D10): PostgreSQL 18 writes
//! a virtual generated column as `GENERATED ALWAYS AS (<expression>)` with no `STORED`
//! (Pagila's `film.length_hours`), and sqlparser 0.64.0 reads that form in PostgreSQL only with
//! `STORED`. A diagram keeps the column as a plain one either way (the reader warns that it is
//! computed), so this pre-pass adds `STORED` after the expression where neither `STORED` nor
//! `VIRTUAL` follows, and the parser reads the rest. Only the parse sees the added token: the
//! reader keeps the tokens as written.

use sqlparser::keywords::Keyword;
use sqlparser::tokenizer::{Span, Token, TokenWithSpan};

fn is_keyword(token: Option<&TokenWithSpan>, keyword: Keyword) -> bool {
    matches!(token, Some(TokenWithSpan { token: Token::Word(word), .. }) if word.keyword == keyword)
}

/// Whether the tokens hold `GENERATED ALWAYS AS (`, so the pre-pass may change them.
fn has_generated_expression(tokens: &[TokenWithSpan]) -> bool {
    tokens.windows(4).any(|window| {
        is_keyword(window.first(), Keyword::GENERATED)
            && is_keyword(window.get(1), Keyword::ALWAYS)
            && is_keyword(window.get(2), Keyword::AS)
            && window[3].token == Token::LParen
    })
}

/// The tokens with `STORED` after every `GENERATED ALWAYS AS (...)` that has neither `STORED`
/// nor `VIRTUAL`. The tokens hold no whitespace.
pub fn add_stored_to_generated_columns(tokens: Vec<TokenWithSpan>) -> Vec<TokenWithSpan> {
    let mut insert_after = Vec::new();
    for index in 0..tokens.len() {
        if !has_generated_expression(&tokens[index..(index + 4).min(tokens.len())]) {
            continue;
        }
        let Some(closing) = closing_parenthesis_after(&tokens, index + 3) else {
            continue;
        };
        let next = tokens.get(closing + 1);
        if !is_keyword(next, Keyword::STORED) && !is_keyword(next, Keyword::VIRTUAL) {
            insert_after.push(closing);
        }
    }
    if insert_after.is_empty() {
        return tokens;
    }
    let mut changed = Vec::with_capacity(tokens.len() + insert_after.len());
    for (index, token) in tokens.into_iter().enumerate() {
        changed.push(token);
        if insert_after.contains(&index) {
            changed.push(stored_keyword());
        }
    }
    changed
}

/// The index of the `)` that closes the `(` at `opening`.
fn closing_parenthesis_after(tokens: &[TokenWithSpan], opening: usize) -> Option<usize> {
    let mut depth = 0_usize;
    for (index, token) in tokens.iter().enumerate().skip(opening) {
        match token.token {
            Token::LParen => depth += 1,
            Token::RParen => {
                depth = depth.checked_sub(1)?;
                if depth == 0 {
                    return Some(index);
                }
            }
            _ => {}
        }
    }
    None
}

fn stored_keyword() -> TokenWithSpan {
    TokenWithSpan::new(Token::make_keyword("STORED"), Span::empty())
}

#[cfg(test)]
mod tests {
    use sqlparser::parser::Parser;

    use super::*;
    use crate::import::sql::SqlFlavor;
    use crate::import::sql::statement_splitter::split_statements;

    fn parses(tokens: Vec<TokenWithSpan>) -> bool {
        Parser::new(SqlFlavor::PostgreSql.sqlparser_dialect())
            .with_tokens_with_locations(tokens)
            .parse_statements()
            .is_ok()
    }

    #[test]
    fn a_virtual_generated_column_parses_once_stored_is_added() {
        let text = "CREATE TABLE film (length integer, length_hours numeric GENERATED ALWAYS AS (round((length)::numeric / 60.0, 1)), title text);";
        let tokens = split_statements(text, SqlFlavor::PostgreSql)
            .remove(0)
            .tokens;
        assert!(has_generated_expression(&tokens));
        assert!(!parses(tokens.clone()));
        let changed = add_stored_to_generated_columns(tokens.clone());
        assert_eq!(changed.len(), tokens.len() + 1);
        assert!(parses(changed));
    }

    #[test]
    fn a_stored_generated_column_and_an_identity_are_unchanged() {
        let text = "CREATE TABLE film (length integer, hours numeric GENERATED ALWAYS AS (length / 60) STORED, id integer GENERATED ALWAYS AS IDENTITY);";
        let tokens = split_statements(text, SqlFlavor::PostgreSql)
            .remove(0)
            .tokens;
        assert_eq!(add_stored_to_generated_columns(tokens.clone()), tokens);
    }
}
