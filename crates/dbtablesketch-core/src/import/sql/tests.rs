//! The SQL importer's statements, dialect rules and slices (part 2 of the Rust core's import:
//! the schema the statements build comes in parts 3 and 4).

use sqlparser::ast::Statement;
use sqlparser::tokenizer::{Location, Token};

use super::*;
use crate::core::CoreEnvironment;
use crate::import::detect_importer;

/// A clock that moves one millisecond each time it is read, so a slice runs out after a few
/// statements.
struct TickingEnvironment {
    now_milliseconds: u64,
}

impl CoreEnvironment for TickingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        self.now_milliseconds += 1;
        self.now_milliseconds
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn input(text: &str, chosen: Option<Dialect>, diagram_dialect: Option<Dialect>) -> ImportInput {
    ImportInput {
        text: text.to_string(),
        bytes: text.as_bytes().to_vec(),
        dialect: chosen,
        diagram_dialect,
    }
}

/// Runs a parse to the end and returns its result and how many slices it took.
fn parse_to_end(input: ImportInput) -> (Result<ParsedImport, CoreFailure>, usize) {
    let mut parse = SqlImporter.start(input);
    let mut environment = TickingEnvironment {
        now_milliseconds: 0,
    };
    let mut slices = 0;
    loop {
        slices += 1;
        let mut slice = WorkSlice::new(&mut environment);
        match parse.advance(&mut slice) {
            Err(failure) => return (Err(failure), slices),
            Ok(ImportStep::Finished(parsed)) => return (Ok(*parsed), slices),
            Ok(ImportStep::Working { done, total }) => {
                assert!(done > 0 && done < total, "{done} of {total}");
            }
        }
    }
}

fn lines(statements: &[SqlStatement]) -> Vec<u64> {
    statements
        .iter()
        .map(|statement| statement.first_line)
        .collect()
}

#[test]
fn statements_start_on_their_first_token_and_empty_ones_are_dropped() {
    let text = "-- a comment\n\n/* a block\n comment */ CREATE TABLE a (id int);;\n;\nCREATE TABLE b (\n  id int\n)";
    let statements = split_statements(text, SqlFlavor::MySql);
    assert_eq!(lines(&statements), vec![4, 6]);
    let first = &statements[0];
    assert_eq!(
        first.tokens.first().map(|token| token.span.start),
        Some(Location::new(4, 13))
    );
    assert!(
        !first
            .tokens
            .iter()
            .any(|token| token.token == Token::SemiColon)
    );
    assert_eq!(
        statements[1].tokens.last().map(|token| token.token.clone()),
        Some(Token::RParen)
    );
}

#[test]
fn delimiter_lines_change_the_statement_end_in_mysql() {
    let text = "DELIMITER ;;\nCREATE TRIGGER t BEFORE INSERT ON a FOR EACH ROW BEGIN\n  SET NEW.x = 1;\nEND ;;\nDELIMITER ;\nCREATE TABLE b (id int);";
    let statements = split_statements(text, SqlFlavor::MySql);
    assert_eq!(lines(&statements), vec![2, 6]);
    assert!(
        statements[0]
            .tokens
            .iter()
            .any(|token| token.token == Token::SemiColon)
    );
    // PostgreSQL has no DELIMITER command: the line is part of a statement.
    let postgresql = split_statements(text, SqlFlavor::PostgreSql);
    assert_eq!(
        postgresql.first().map(|statement| statement.first_line),
        Some(1)
    );
}

#[test]
fn psql_meta_commands_and_copy_data_are_passed_over() {
    let text = "\\restrict key\nCREATE TABLE a (id int);\nCOPY a (id) FROM stdin;\n1\n\\N\n\\.\n  \\connect shop\nCREATE TABLE b (id int);\n\\unrestrict key\n";
    let statements = split_statements(text, SqlFlavor::PostgreSql);
    assert_eq!(lines(&statements), vec![2, 3, 8]);
    // A backslash after a statement has begun is part of it.
    let inside = split_statements("SELECT\n\\x;", SqlFlavor::PostgreSql);
    assert_eq!(lines(&inside), vec![1]);
}

#[test]
fn mysql_versioned_comments_are_code_and_open_their_statement() {
    let text = "/*!40101 SET NAMES utf8 */;\n/* plain */;\n# a comment\nCREATE TABLE a (id int) /*!50100 ENGINE=InnoDB */;";
    let statements = split_statements(text, SqlFlavor::MySql);
    assert_eq!(lines(&statements), vec![1, 4]);
    let parsed = parse_statement(statements[0].clone(), SqlFlavor::MySql);
    assert!(
        matches!(parsed.result.as_deref(), Ok([Statement::Set(_)])),
        "{parsed:?}"
    );
}

#[test]
fn strings_names_and_dollar_quotes_hide_their_semicolons() {
    let mysql = "INSERT INTO a VALUES ('x;\\'y', \"q;\", `n;`);\nSELECT 1;";
    assert_eq!(
        lines(&split_statements(mysql, SqlFlavor::MySql)),
        vec![1, 2]
    );
    let postgresql = "CREATE FUNCTION f() RETURNS int AS $body$ SELECT 1; $body$ LANGUAGE sql;\nSELECT E'a\\';b';\nSELECT 2;";
    assert_eq!(
        lines(&split_statements(postgresql, SqlFlavor::PostgreSql)),
        vec![1, 2, 3]
    );
}

#[test]
fn a_backslash_before_a_wide_character_keeps_the_scan_on_character_boundaries() {
    let text = "INSERT INTO a VALUES ('\\\u{e9}', '\\\u{1f4e6};');\nSELECT 1;";
    assert_eq!(lines(&split_statements(text, SqlFlavor::MySql)), vec![1, 2]);
}

#[test]
fn a_statement_sqlparser_cannot_tokenize_fails_alone() {
    let text = "CREATE TABLE a (id int);\nSELECT 'unterminated\n";
    let statements = split_statements(text, SqlFlavor::PostgreSql);
    assert_eq!(lines(&statements), vec![1, 2]);
    assert_eq!(statements[0].tokenizer_error, None);
    assert!(statements[1].tokenizer_error.is_some());
    let failed = parse_statement(statements[1].clone(), SqlFlavor::PostgreSql);
    assert!(failed.result.is_err());
}

#[test]
fn the_sql_importer_is_in_the_registry_after_json() {
    let formats: Vec<&str> = crate::import::IMPORTERS
        .iter()
        .map(|importer| importer.format())
        .collect();
    assert_eq!(formats, vec!["dbtablesketch", "sql"]);
    assert_eq!(
        detect_importer("CREATE TABLE a (id int);").map(|importer| importer.format()),
        Some("sql")
    );
}

#[test]
fn the_dialect_is_chosen_then_detected_then_the_diagrams_then_mysql() {
    let signless = "CREATE TABLE plain (id int PRIMARY KEY);";
    let postgresql = "CREATE TABLE orders (id SERIAL PRIMARY KEY);";
    let dialect_of = |text: &str, chosen: Option<Dialect>, diagram: Option<Dialect>| {
        parse_to_end(input(text, chosen, diagram))
            .0
            .map(|parsed| parsed.dialect)
    };
    assert_eq!(
        dialect_of(postgresql, Some(Dialect::Mariadb), None),
        Ok(Dialect::Mariadb)
    );
    assert_eq!(
        dialect_of(postgresql, None, Some(Dialect::Mysql)),
        Ok(Dialect::Postgresql)
    );
    assert_eq!(
        dialect_of(signless, None, Some(Dialect::Postgresql)),
        Ok(Dialect::Postgresql)
    );
    // AC: DB-05.2
    assert_eq!(dialect_of(signless, None, None), Ok(Dialect::Mysql));
    assert_eq!(
        dialect_of(signless, None, Some(Dialect::Sqlite)),
        Ok(Dialect::Mysql)
    );
}

#[test]
fn a_chosen_dialect_the_importer_cannot_read_is_unsupported() {
    let (result, _) = parse_to_end(input(
        "CREATE TABLE a (id int);",
        Some(Dialect::Sqlserver),
        Some(Dialect::Mysql),
    ));
    let failure = result.expect_err("SQL Server is not read yet");
    assert_eq!(failure.code, ErrorCode::Unsupported);
    assert_eq!(
        failure.message,
        "SQL import reads MySQL, MariaDB and PostgreSQL for now, not sqlserver"
    );
    assert_eq!(
        failure.details,
        Some(Map::from_iter([(
            "dialect".to_string(),
            json!("sqlserver")
        )]))
    );
}

#[test]
fn a_long_input_is_parsed_in_slices_with_its_statement_count() {
    let text: String = (0..200)
        .map(|index| format!("CREATE TABLE t{index} (id int PRIMARY KEY);\n"))
        .collect();
    let (result, slices) = parse_to_end(input(&text, None, None));
    let parsed = result.expect("the input parses");
    assert_eq!(parsed.format, "sql");
    assert!(slices > 1, "{slices} slices");
}

#[test]
fn every_statement_is_parsed_alone_and_a_failure_is_kept_with_its_line() {
    let text = "CREATE TABLE a (id int);\nCREATE TABLE (;\nCREATE TABLE b (id int);";
    let parsed: Vec<ParsedStatement> = split_statements(text, SqlFlavor::MySql)
        .into_iter()
        .map(|statement| parse_statement(statement, SqlFlavor::MySql))
        .collect();
    let outcomes: Vec<(u64, bool)> = parsed
        .iter()
        .map(|statement| (statement.first_line, statement.result.is_ok()))
        .collect();
    assert_eq!(outcomes, vec![(1, true), (2, false), (3, true)]);
    assert!(!parsed[1].tokens.is_empty());
}

#[test]
fn every_prefix_of_an_input_splits_without_failing() {
    let text = "/*!40101 SET a='\u{e9}\\\u{1f4e6}' */;\nDELIMITER //\nCREATE x \"q\\\u{e9}\" `b` E'\\'' $t$ \u{1f4e6} $t$ 1.5e3 0x1f .5 ::text //\nDELIMITER ;\n\\connect db\nCOPY a FROM stdin;\n\\N\t\u{e9}\n\\.\n/* \u{1f4e6} */ -- \u{e9}\n# x\nSELECT 'end";
    for (end, _) in text.char_indices() {
        for flavor in [SqlFlavor::MySql, SqlFlavor::PostgreSql] {
            for statement in split_statements(&text[..end], flavor) {
                parse_statement(statement, flavor);
            }
        }
    }
}
