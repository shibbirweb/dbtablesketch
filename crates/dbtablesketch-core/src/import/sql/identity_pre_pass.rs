//! One gap in sqlparser worked around before parsing (decision D3, spike #306): `pg_dump` writes
//! identity columns as `ALTER TABLE ... ALTER COLUMN ... ADD GENERATED ... AS IDENTITY (SEQUENCE
//! NAME <name> START WITH ...)`, and sqlparser 0.64.0 reads the sequence options in the
//! parentheses but not `SEQUENCE NAME`. A diagram needs only the identity flag, not the
//! sequence's name, so this pre-pass drops `SEQUENCE NAME <name>` from a PostgreSQL statement's
//! tokens and the parser reads the rest.

use sqlparser::keywords::Keyword;
use sqlparser::tokenizer::{Token, TokenWithSpan};

fn is_keyword(token: Option<&TokenWithSpan>, keyword: Keyword) -> bool {
    matches!(token, Some(TokenWithSpan { token: Token::Word(word), .. }) if word.keyword == keyword)
}

/// The tokens with every `SEQUENCE NAME <name>` right after `AS IDENTITY (` left out. The tokens
/// hold no whitespace.
pub fn drop_identity_sequence_name(tokens: Vec<TokenWithSpan>) -> Vec<TokenWithSpan> {
    let mut kept: Vec<TokenWithSpan> = Vec::with_capacity(tokens.len());
    let mut index = 0;
    while index < tokens.len() {
        let opens_identity_options = kept.len() >= 3
            && is_keyword(kept.get(kept.len() - 3), Keyword::AS)
            && is_keyword(kept.get(kept.len() - 2), Keyword::IDENTITY)
            && kept
                .last()
                .is_some_and(|token| token.token == Token::LParen);
        if opens_identity_options
            && is_keyword(tokens.get(index), Keyword::SEQUENCE)
            && is_keyword(tokens.get(index + 1), Keyword::NAME)
        {
            // Skip `SEQUENCE NAME` and the name: a word, then `.word` for each qualifier.
            index += 3;
            while tokens
                .get(index)
                .is_some_and(|token| token.token == Token::Period)
            {
                index += 2;
            }
            continue;
        }
        kept.push(tokens[index].clone());
        index += 1;
    }
    kept
}

#[cfg(test)]
mod tests {
    use sqlparser::ast::{AlterColumnOperation, AlterTableOperation, Statement};
    use sqlparser::parser::Parser;

    use super::*;
    use crate::import::sql::SqlFlavor;
    use crate::import::sql::statement_splitter::split_statements;

    fn parse_postgresql(text: &str, use_pre_pass: bool) -> Result<Vec<Statement>, String> {
        let statement = split_statements(text, SqlFlavor::PostgreSql).remove(0);
        let tokens = if use_pre_pass {
            drop_identity_sequence_name(statement.tokens)
        } else {
            statement.tokens
        };
        Parser::new(SqlFlavor::PostgreSql.sqlparser_dialect())
            .with_tokens_with_locations(tokens)
            .parse_statements()
            .map_err(|error| error.to_string())
    }

    #[test]
    fn an_identity_sequence_name_is_dropped_so_the_statement_parses() {
        let text = "ALTER TABLE public.actor ALTER COLUMN actor_id ADD GENERATED ALWAYS AS IDENTITY (\n    SEQUENCE NAME public.actor_actor_id_seq\n    START WITH 1\n    INCREMENT BY 1\n);";
        assert!(parse_postgresql(text, false).is_err());
        let statements = parse_postgresql(text, true).expect("the pre-pass makes it parse");
        let Statement::AlterTable(alter_table) = &statements[0] else {
            panic!("an ALTER TABLE, not {statements:?}");
        };
        assert!(matches!(
            &alter_table.operations[0],
            AlterTableOperation::AlterColumn {
                op: AlterColumnOperation::AddGenerated { .. },
                ..
            }
        ));
    }

    #[test]
    fn a_statement_without_an_identity_sequence_name_is_unchanged() {
        let text = "CREATE TABLE sequence_names (name text, sequence integer GENERATED ALWAYS AS IDENTITY (START WITH 5));";
        let statement = split_statements(text, SqlFlavor::PostgreSql).remove(0);
        assert_eq!(
            drop_identity_sequence_name(statement.tokens.clone()),
            statement.tokens
        );
    }
}
