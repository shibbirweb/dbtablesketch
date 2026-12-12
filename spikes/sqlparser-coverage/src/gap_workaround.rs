//! Part 3, step 3: one gap worked around on the statements that fail. `pg_dump` writes identity
//! columns as `ALTER TABLE ... ALTER COLUMN ... ADD GENERATED ... AS IDENTITY (SEQUENCE NAME
//! <name> START WITH ...)`, and sqlparser 0.64.0 reads the sequence options in the parentheses
//! but not `SEQUENCE NAME`. A diagram needs only the identity flag, not the sequence's name, so
//! this pre-pass drops `SEQUENCE NAME <name>` from the tokens and parses the rest.
//!
//! A custom dialect's `parse_statement` hook was the first idea, but a wrapper dialect has to
//! forward every `Dialect` method its base overrides (64 for `PostgreSqlDialect`), and
//! `derive_dialect!` overrides plain values only, not hooks; a token pre-pass needs none of that.

use sqlparser::ast::{AlterColumnOperation, AlterTableOperation, Statement};
use sqlparser::dialect::PostgreSqlDialect;
use sqlparser::keywords::Keyword;
use sqlparser::parser::{Parser, ParserError};
use sqlparser::tokenizer::{Token, TokenWithSpan, Tokenizer};

fn is_keyword(token: Option<&TokenWithSpan>, keyword: Keyword) -> bool {
    matches!(token, Some(TokenWithSpan { token: Token::Word(word), .. }) if word.keyword == keyword)
}

/// Parses a PostgreSQL statement with every `AS IDENTITY (SEQUENCE NAME <name>` left out.
pub fn parse_without_identity_sequence_name(text: &str) -> Result<Vec<Statement>, ParserError> {
    let dialect = PostgreSqlDialect {};
    let tokens: Vec<TokenWithSpan> = Tokenizer::new(&dialect, text)
        .tokenize_with_location()?
        .into_iter()
        .filter(|token| !matches!(token.token, Token::Whitespace(_)))
        .collect();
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
    Parser::new(&dialect)
        .with_tokens_with_locations(kept)
        .parse_statements()
}

/// Whether a parsed statement holds an `ADD GENERATED ... AS IDENTITY` column change, and its
/// sequence options as sqlparser prints them.
pub fn identity_change(statements: &[Statement]) -> Option<String> {
    statements.iter().find_map(|statement| {
        let Statement::AlterTable(alter_table) = statement else {
            return None;
        };
        alter_table
            .operations
            .iter()
            .find_map(|operation| match operation {
                AlterTableOperation::AlterColumn {
                    column_name,
                    op:
                        AlterColumnOperation::AddGenerated {
                            generated_as,
                            sequence_options,
                        },
                } => Some(format!(
                    "{}.{column_name}: {generated_as:?}, {} sequence options",
                    alter_table.name,
                    sequence_options.as_ref().map_or(0, Vec::len),
                )),
                _ => None,
            })
    })
}

/// Runs the pre-pass on every statement of the PostgreSQL dumps: which failing statements it
/// makes parse, and whether it changes any statement that already parsed. Writes
/// `results/gap-workaround.md` and prints it.
pub fn run(results_folder: &std::path::Path) {
    use std::fmt::Write as _;

    let mut now_parsing = Vec::new();
    let mut still_failing_count = 0;
    let mut unchanged_count = 0;
    let mut changed = Vec::new();
    for fixture in crate::fixtures::FIXTURES
        .iter()
        .filter(|fixture| !fixture.is_mysql())
    {
        let text = std::fs::read_to_string(fixture.path()).expect("the fixture can be read");
        let dialect = fixture.dialect();
        let split = crate::statement_splitter::split_statements(&text, dialect.as_ref(), false);
        for statement in &split.statements {
            let workaround = parse_without_identity_sequence_name(&statement.text);
            match crate::parse_statement(dialect.as_ref(), statement) {
                Ok(parsed) => {
                    if workaround.as_ref().ok() == Some(&parsed) {
                        unchanged_count += 1;
                    } else {
                        changed.push(format!(
                            "`{}`:{}",
                            fixture.relative_path, statement.first_line
                        ));
                    }
                }
                Err(_) => match workaround {
                    Ok(parsed) => now_parsing.push(format!(
                        "| `{}`:{} | {} |",
                        fixture.relative_path,
                        statement.first_line,
                        identity_change(&parsed)
                            .unwrap_or_else(|| String::from("no identity change")),
                    )),
                    Err(_) => still_failing_count += 1,
                },
            }
        }
    }

    let mut report = format!(
        "# Gap workaround\n\n\
         Written by `cargo run --release -- --gaps` in `spikes/sqlparser-coverage` (sqlparser \
         0.64.0); rewritten on every run. `src/gap_workaround.rs` drops `SEQUENCE NAME <name>` \
         after `AS IDENTITY (` and parses the rest, on every statement of the 8 PostgreSQL dumps.\n\n\
         - Statements that parsed before and parse to the same AST with the pre-pass: {unchanged_count}\n\
         - Statements that parsed before and parse differently with it: {}\n\
         - Failing statements the pre-pass makes parse: {}\n\
         - Failing statements that still fail: {still_failing_count}\n\n\
         | Dump and line | Identity change read |\n|---|---|\n",
        changed.len(),
        now_parsing.len(),
    );
    for line in &now_parsing {
        let _ = writeln!(report, "{line}");
    }
    for place in &changed {
        let _ = writeln!(report, "\nChanged: {place}");
    }
    print!("{report}");
    std::fs::write(results_folder.join("gap-workaround.md"), report)
        .expect("the report can be written");
}
