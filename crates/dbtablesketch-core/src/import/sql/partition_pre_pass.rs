//! A fourth gap in sqlparser worked around before parsing: it does not read the `PARTITION BY` of
//! MySQL and MariaDB after a table's options (by range, list, hash or key, with subpartitions), so
//! a partitioned table was skipped as a whole (#1050). The partitions are the last part of a
//! `CREATE TABLE` and a diagram has no place for them, so this pre-pass leaves them out. Only the
//! parse sees the change: the reader keeps the tokens as written and names the partitions in the
//! import log.

use sqlparser::keywords::Keyword;
use sqlparser::tokenizer::{Token, TokenWithSpan};

fn is_keyword(token: Option<&TokenWithSpan>, keyword: Keyword) -> bool {
    matches!(token, Some(TokenWithSpan { token: Token::Word(word), .. }) if word.keyword == keyword)
}

/// Where the `PARTITION BY` of a `CREATE TABLE` is. Brackets are counted on tokens, so one in a
/// string is not one.
fn partition_by_position(tokens: &[TokenWithSpan]) -> Option<usize> {
    if !is_keyword(tokens.first(), Keyword::CREATE) {
        return None;
    }
    let definitions = tokens
        .iter()
        .position(|token| token.token == Token::LParen)?;
    if !tokens[..definitions]
        .iter()
        .any(|token| is_keyword(Some(token), Keyword::TABLE))
    {
        return None;
    }
    let mut depth = 0_usize;
    for (index, token) in tokens.iter().enumerate().skip(definitions) {
        match token.token {
            Token::LParen => depth += 1,
            Token::RParen => depth = depth.checked_sub(1)?,
            _ if depth == 0
                && is_keyword(Some(token), Keyword::PARTITION)
                && is_keyword(tokens.get(index + 1), Keyword::BY) =>
            {
                return Some(index);
            }
            _ => {}
        }
    }
    None
}

/// The tokens of a `CREATE TABLE` up to its `PARTITION BY`; unchanged otherwise.
pub fn drop_table_partitions(mut tokens: Vec<TokenWithSpan>) -> Vec<TokenWithSpan> {
    if let Some(partition_position) = partition_by_position(&tokens) {
        tokens.truncate(partition_position);
    }
    tokens
}

#[cfg(test)]
mod tests {
    use sqlparser::parser::Parser;

    use super::*;
    use crate::import::sql::SqlFlavor;
    use crate::import::sql::statement_splitter::split_statements;

    fn tokens_of(text: &str) -> Vec<TokenWithSpan> {
        split_statements(text, SqlFlavor::MySql).remove(0).tokens
    }

    fn parses(tokens: Vec<TokenWithSpan>) -> bool {
        Parser::new(SqlFlavor::MySql.sqlparser_dialect())
            .with_tokens_with_locations(tokens)
            .parse_statements()
            .is_ok()
    }

    // AC: IM-07.1
    #[test]
    fn a_table_partitioned_in_any_way_parses_once_its_partitions_are_dropped() {
        for partitions in [
            "PARTITION BY RANGE (YEAR(day)) (PARTITION p0 VALUES LESS THAN (2025), PARTITION p1 VALUES LESS THAN MAXVALUE)",
            "PARTITION BY RANGE COLUMNS (day) (PARTITION p0 VALUES LESS THAN ('2025-01-01'))",
            "PARTITION BY LIST (id) (PARTITION p0 VALUES IN (1, 2) COMMENT = 'one ) two')",
            "PARTITION BY LINEAR HASH (id) PARTITIONS 4",
            "PARTITION BY KEY () PARTITIONS 4",
            "PARTITION BY RANGE (id) SUBPARTITION BY HASH (id) (PARTITION p0 VALUES LESS THAN (9) (SUBPARTITION s0, SUBPARTITION s1))",
            "/*!50100 PARTITION BY KEY (id) (PARTITION p0 ENGINE = InnoDB) */",
        ] {
            let table = "CREATE TABLE days (id int, day date) ENGINE=InnoDB COMMENT='a ( b'";
            let tokens = tokens_of(&format!("{table}\n{partitions};"));
            assert!(!parses(tokens.clone()), "{partitions}");
            let changed = drop_table_partitions(tokens);
            assert_eq!(changed.len(), tokens_of(table).len(), "{partitions}");
            assert!(parses(changed), "{partitions}");
        }
    }

    #[test]
    fn other_statements_are_unchanged() {
        for text in [
            "CREATE TABLE days (`partition` int, `by` int) ENGINE=InnoDB;",
            "CREATE TABLE ranks AS SELECT rank() OVER (PARTITION BY id) FROM days;",
            "ALTER TABLE days PARTITION BY HASH (id) PARTITIONS 4;",
        ] {
            let tokens = tokens_of(text);
            assert_eq!(drop_table_partitions(tokens.clone()), tokens, "{text}");
        }
    }
}
