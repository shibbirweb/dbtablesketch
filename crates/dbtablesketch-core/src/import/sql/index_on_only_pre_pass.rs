//! A third gap in sqlparser worked around before parsing (decision D10): `pg_dump` writes the
//! index of a partitioned table as `CREATE INDEX <name> ON ONLY <table> ...` (Pagila's
//! `payment_uuid_key`), and sqlparser 0.64.0 does not read `ONLY` there. The index is the same
//! for a diagram either way, so this pre-pass drops that `ONLY` and the parser reads the rest.
//! Only the parse sees the change: the reader keeps the tokens as written.

use sqlparser::keywords::Keyword;
use sqlparser::tokenizer::{Token, TokenWithSpan};

fn is_keyword(token: Option<&TokenWithSpan>, keyword: Keyword) -> bool {
    matches!(token, Some(TokenWithSpan { token: Token::Word(word), .. }) if word.keyword == keyword)
}

/// Where the `ONLY` of `CREATE ... INDEX ... ON ONLY` is, before the index's parts.
fn index_only_position(tokens: &[TokenWithSpan]) -> Option<usize> {
    if !is_keyword(tokens.first(), Keyword::CREATE) {
        return None;
    }
    let before_parts = tokens
        .iter()
        .position(|token| token.token == Token::LParen)
        .unwrap_or(tokens.len());
    let words = &tokens[..before_parts];
    if !words
        .iter()
        .any(|token| is_keyword(Some(token), Keyword::INDEX))
    {
        return None;
    }
    words
        .windows(2)
        .position(|pair| {
            is_keyword(pair.first(), Keyword::ON) && is_keyword(pair.get(1), Keyword::ONLY)
        })
        .map(|on_position| on_position + 1)
}

/// The tokens without the `ONLY` of `CREATE INDEX ... ON ONLY <table>`; unchanged otherwise.
pub fn drop_index_on_only(mut tokens: Vec<TokenWithSpan>) -> Vec<TokenWithSpan> {
    if let Some(only_position) = index_only_position(&tokens) {
        tokens.remove(only_position);
    }
    tokens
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
    fn an_index_on_only_a_partitioned_table_parses_once_only_is_dropped() {
        let text = "CREATE UNIQUE INDEX payment_uuid_key ON ONLY public.payment USING btree (uuid, payment_date);";
        let tokens = split_statements(text, SqlFlavor::PostgreSql)
            .remove(0)
            .tokens;
        assert!(!parses(tokens.clone()));
        let changed = drop_index_on_only(tokens.clone());
        assert_eq!(changed.len(), tokens.len() - 1);
        assert!(parses(changed));
    }

    #[test]
    fn other_statements_are_unchanged() {
        let text = "CREATE INDEX only_index ON payment (only);";
        let tokens = split_statements(text, SqlFlavor::PostgreSql)
            .remove(0)
            .tokens;
        assert_eq!(drop_index_on_only(tokens.clone()), tokens);
    }
}
