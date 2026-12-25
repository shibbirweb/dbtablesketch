//! The SQL importer: statements, dialect rules and slices, and the tables, columns and keys the
//! statements build.

use sqlparser::ast::Statement;
use sqlparser::tokenizer::{Location, Token};

use serde_json::json;

use super::*;
use crate::core::CoreEnvironment;
use crate::import::{ImportInput, ImportStep, ParsedImport, detect_importer};
use crate::jobs::WorkSlice;
use crate::model::Dialect;
use crate::protocol::CoreFailure;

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
        failed_statements: Vec::new(),
    }
}

/// Runs a parse to the end and returns its result and how many slices it took.
fn parse_to_end(input: ImportInput) -> (Result<ParsedImport, CoreFailure>, usize) {
    let mut parse = SqlImporter
        .start(input)
        .expect("this build reads the format");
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
fn a_postgresql_comment_holds_others_and_a_mysql_one_ends_at_the_first_end() {
    let text = "/* a /* b */ ; */\nSELECT 1;";
    let postgresql = split_statements(text, SqlFlavor::PostgreSql);
    assert_eq!(lines(&postgresql), vec![2]);
    let mysql = split_statements(text, SqlFlavor::MySql);
    assert_eq!(lines(&mysql), vec![1]);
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
fn the_sandbox_line_of_mariadb_dump_is_a_comment() {
    let text = "/*M!999999\\- enable the sandbox mode */ \n/*M!100616 SET NAMES utf8mb4 */;\nCREATE TABLE a (id int);";
    let statements = split_statements(text, SqlFlavor::MySql);
    assert_eq!(lines(&statements), vec![2, 3]);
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
fn the_sql_importer_is_the_last_in_the_registry() {
    let formats: Vec<&str> = crate::import::IMPORTERS
        .iter()
        .map(|importer| importer.format())
        .collect();
    assert_eq!(formats, vec!["dbtablesketch", "rails", "dbml", "sql"]);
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
        dialect_of(signless, None, Some(Dialect::Sqlserver)),
        Ok(Dialect::Sqlserver)
    );
}

// AC: DB-05.2
#[test]
fn sql_with_no_signs_imported_into_a_sqlite_diagram_reads_as_sqlite() {
    let (result, _) = parse_to_end(input(
        "CREATE TABLE plain (id int PRIMARY KEY);",
        None,
        Some(Dialect::Sqlite),
    ));
    assert_eq!(result.map(|parsed| parsed.dialect), Ok(Dialect::Sqlite));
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
    let text = "/*!40101 SET a='\u{e9}\\\u{1f4e6}' */;\nDELIMITER //\nCREATE x \"q\\\u{e9}\" `b` E'\\'' $t$ \u{1f4e6} $t$ 1.5e3 0x1f .5 ::text [\u{e9}] [\u{1f4e6} //\nDELIMITER ;\n\\connect db\nCOPY a FROM stdin;\n\\N\t\u{e9}\n\\.\n/* \u{1f4e6} */ -- \u{e9}\n# x\nSELECT 'end";
    for (end, _) in text.char_indices() {
        for flavor in [SqlFlavor::MySql, SqlFlavor::PostgreSql, SqlFlavor::Sqlite] {
            for statement in split_statements(&text[..end], flavor) {
                parse_statement(statement, flavor);
            }
        }
    }
}

/// Imports the text in the dialect and returns the result as JSON, as `import.parse` keeps it.
fn import_json(text: &str, dialect: Dialect) -> serde_json::Value {
    let (result, _) = parse_to_end(input(text, Some(dialect), None));
    let parsed = result.expect("the input parses");
    let payload: serde_json::Value =
        serde_json::from_str(&parsed.clipboard_text(&parsed.layout)).expect("the payload is JSON");
    serde_json::json!({
        "schema": payload["schema"],
        "warnings": parsed.warnings,
        "skipped": parsed.skipped,
    })
}

fn column<'value>(imported: &'value serde_json::Value, name: &str) -> &'value serde_json::Value {
    imported["schema"]["tables"][0]["columns"]
        .as_array()
        .expect("columns")
        .iter()
        .find(|column| column["name"] == name)
        .unwrap_or_else(|| panic!("a column {name} in {imported}"))
}

#[test]
fn mysql_column_options_are_read_into_the_column() {
    let imported = import_json(
        "CREATE TABLE `orders` (\n  `id` int unsigned NOT NULL AUTO_INCREMENT COMMENT 'the key',\n  `name` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT 'none',\n  `price` decimal(10,2) DEFAULT '0.50',\n  `state` enum('new','paid') NULL,\n  `code` char(3) UNIQUE KEY,\n  `changed` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n  `twice` int AS (`id` * 2) STORED,\n  CONSTRAINT `positive` CHECK (`id` > 0),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB COMMENT='Orders';",
        Dialect::Mysql,
    );
    let id = column(&imported, "id");
    assert_eq!(
        id["type"],
        serde_json::json!({ "name": "int", "params": [], "array_dims": 0 })
    );
    assert_eq!(
        (
            &id["unsigned"],
            &id["auto_increment"],
            &id["primary_key"],
            &id["nullable"]
        ),
        (
            &serde_json::json!(true),
            &serde_json::json!(true),
            &serde_json::json!(true),
            &serde_json::json!(false)
        )
    );
    assert_eq!(id["comment"], "the key");
    assert_eq!(
        column(&imported, "name")["default"],
        serde_json::json!({ "kind": "string", "value": "none" })
    );
    assert_eq!(
        column(&imported, "price")["default"],
        serde_json::json!({ "kind": "number", "value": 0.5 })
    );
    assert_eq!(
        column(&imported, "price")["type"]["params"],
        // The clipboard text writes numbers as JavaScript does: `10`, not `10.0`.
        serde_json::json!([10, 2])
    );
    assert_eq!(
        column(&imported, "state")["type"]["values"],
        serde_json::json!(["new", "paid"])
    );
    assert_eq!(column(&imported, "code")["unique"], true);
    assert_eq!(
        column(&imported, "changed")["default"],
        serde_json::json!({ "kind": "expression", "value": "CURRENT_TIMESTAMP" })
    );
    assert_eq!(imported["schema"]["tables"][0]["comment"], "Orders");
    assert_eq!(
        imported["schema"]["tables"][0]["checks"][0]["expression"],
        "`id` > 0"
    );
    assert_eq!(
        imported["warnings"],
        serde_json::json!([
            { "line": 7, "message": "Column orders.changed: ON UPDATE CURRENT_TIMESTAMP is not kept" },
            { "line": 8, "message": "Column twice is computed from (`id` * 2); it is imported as a plain column" },
        ])
    );
}

#[test]
fn postgresql_type_aliases_serials_identities_enums_and_defaults_are_read() {
    let imported = import_json(
        "CREATE TYPE public.mood AS ENUM ('sad', 'happy');\nCREATE TABLE public.people (\n    id serial,\n    code integer GENERATED ALWAYS AS IDENTITY (START WITH 5),\n    name character varying(20) DEFAULT 'x'::character varying NOT NULL,\n    seen timestamp with time zone DEFAULT now(),\n    tags text[],\n    mood public.mood,\n    score integer DEFAULT -1,\n    number bigint DEFAULT nextval('people_number_seq'::regclass),\n    hours numeric GENERATED ALWAYS AS (score / 60)\n);",
        Dialect::Postgresql,
    );
    assert_eq!(column(&imported, "id")["type"]["name"], "integer");
    assert_eq!(column(&imported, "id")["auto_increment"], true);
    assert_eq!(column(&imported, "code")["auto_increment"], true);
    assert_eq!(
        column(&imported, "name")["type"],
        serde_json::json!({ "name": "varchar", "params": [20], "array_dims": 0 })
    );
    assert_eq!(
        column(&imported, "name")["default"],
        serde_json::json!({ "kind": "string", "value": "x" })
    );
    assert_eq!(column(&imported, "seen")["type"]["name"], "timestamptz");
    assert_eq!(
        column(&imported, "seen")["default"],
        serde_json::json!({ "kind": "expression", "value": "now()" })
    );
    assert_eq!(column(&imported, "tags")["type"]["array_dims"], 1);
    let mood_id = &imported["schema"]["enums"][0]["id"];
    assert_eq!(
        column(&imported, "mood")["type"],
        serde_json::json!({ "enum_id": mood_id, "array_dims": 0 })
    );
    assert_eq!(
        column(&imported, "score")["default"],
        serde_json::json!({ "kind": "number", "value": -1 })
    );
    assert_eq!(
        column(&imported, "number")["default"],
        serde_json::Value::Null
    );
    assert_eq!(column(&imported, "number")["auto_increment"], true);
    // A virtual generated column (no STORED) parses through the pre-pass (D10) and is kept.
    assert_eq!(
        imported["warnings"],
        serde_json::json!([{ "line": 11, "message": "Column hours is computed from (score / 60); it is imported as a plain column" }])
    );
}

#[test]
fn a_dropped_table_is_left_out_and_a_redefined_one_keeps_the_later_definition() {
    let imported = import_json(
        "CREATE TABLE old (id int);\nDROP TABLE IF EXISTS old;\nCREATE TABLE kept (id int);\nCREATE TABLE kept (id int, name text);",
        Dialect::Mysql,
    );
    let tables = imported["schema"]["tables"].as_array().expect("tables");
    assert_eq!(tables.len(), 1);
    assert_eq!(tables[0]["columns"].as_array().map(Vec::len), Some(2));
    assert_eq!(
        imported["warnings"],
        serde_json::json!([{ "line": 4, "message": "Table kept is defined again; the later definition is kept" }])
    );
}

// AC: IM-05.1
#[test]
fn im_05_1_a_unique_index_over_some_rows_is_imported_as_a_plain_index() {
    let text = "CREATE TABLE books (id integer PRIMARY KEY);
CREATE TABLE loans (
  id integer PRIMARY KEY,
  book_id integer REFERENCES books (id),
  member_id integer,
  returned_at text
);
CREATE UNIQUE INDEX open_loans ON loans (book_id) WHERE returned_at IS NULL;
CREATE UNIQUE INDEX open_member_loans ON loans (book_id, member_id) WHERE returned_at IS NULL;
CREATE INDEX returned_loans ON loans (member_id) WHERE returned_at IS NOT NULL;";
    for dialect in [Dialect::Postgresql, Dialect::Sqlite] {
        let imported = import_json(text, dialect);
        let loans = &imported["schema"]["tables"][1];
        assert_eq!(loans["columns"][1]["name"], json!("book_id"), "{dialect:?}");
        assert_eq!(loans["columns"][1]["unique"], json!(false), "{dialect:?}");
        let indexes: Vec<_> = loans["indexes"]
            .as_array()
            .expect("the table has indexes")
            .iter()
            .map(|index| {
                (
                    index["name"].clone(),
                    index["kind"].clone(),
                    index["parts"].as_array().map(Vec::len),
                )
            })
            .collect();
        assert_eq!(
            indexes,
            vec![
                (json!("open_loans"), json!("index"), Some(1)),
                (json!("open_member_loans"), json!("index"), Some(2)),
                (json!("returned_loans"), json!("index"), Some(1)),
            ],
            "{dialect:?}"
        );
        assert_eq!(
            imported["schema"]["relationships"][0]["kind"],
            json!("many_to_one"),
            "{dialect:?}"
        );
        assert_eq!(
            imported["warnings"],
            json!([
                { "line": 8, "message": "Index open_loans is unique only for rows where returned_at IS NULL; it was imported as a plain index" },
                { "line": 9, "message": "Index open_member_loans is unique only for rows where returned_at IS NULL; it was imported as a plain index" },
                { "line": 10, "message": "Index returned_loans only covers rows where returned_at IS NOT NULL; it was imported for every row" },
            ]),
            "{dialect:?}"
        );
    }
}

// AC: CR-03.6
#[test]
fn cr_03_6_a_statement_sqlparser_cannot_parse_is_a_warning_and_a_skipped_entry() {
    let imported = import_json(
        "CREATE TABLE a (id int);\nCREATE TABLE b (id int,, name text);\nINSERT INTO a VALUES (1);\nCREATE TABLE c (id int);",
        Dialect::Mysql,
    );
    let names: Vec<&str> = imported["schema"]["tables"]
        .as_array()
        .expect("tables")
        .iter()
        .filter_map(|table| table["name"].as_str())
        .collect();
    assert_eq!(names, vec!["a", "c"]);
    let warning = &imported["warnings"][0];
    assert_eq!(warning["line"], 2);
    assert!(
        warning["message"]
            .as_str()
            .is_some_and(|message| message.starts_with("This statement could not be read (")),
        "{warning}"
    );
    assert_eq!(
        imported["skipped"],
        serde_json::json!([
            { "line": 2, "statement": "CREATE TABLE b (id int,, name text)" },
            { "line": 3, "statement": "INSERT INTO a VALUES (1)" },
        ])
    );
}

#[test]
fn a_skipped_statement_is_summed_up_on_one_line_without_versioned_comment_markers() {
    assert_eq!(
        statement_summary_of("/*!50001 CREATE VIEW v\n   AS SELECT 1 */"),
        "CREATE VIEW v AS SELECT 1"
    );
    let long = format!("INSERT INTO a VALUES ({})", "1, ".repeat(40));
    let summary = statement_summary_of(&long);
    assert_eq!(summary.len(), 100);
    assert!(summary.ends_with("..."));
}

/// What a [`StatementWatch`] heard, shared with the test that gave it away.
#[derive(Debug, Default)]
struct HeardStatements {
    events: std::rc::Rc<std::cell::RefCell<Vec<String>>>,
}

impl crate::import::StatementWatch for HeardStatements {
    fn statement_starts(&mut self, index: u64) {
        self.events.borrow_mut().push(format!("starts {index}"));
    }

    fn statement_ends(&mut self) {
        self.events.borrow_mut().push("ends".to_string());
    }
}

// AC: CR-04.7
#[test]
fn cr_04_7_failed_statements_are_reported_and_skipped_without_reading_them() {
    let text = "CREATE TABLE a (id int);\nCREATE TABLE b (id int);\nCREATE TABLE c (id int);\nCREATE TABLE d (id int);";
    let mut parse_input = input(text, Some(Dialect::Mysql), None);
    parse_input.failed_statements = vec![
        crate::import::FailedStatement {
            index: 1,
            reason: "it is nested too deeply to read here".to_string(),
        },
        crate::import::FailedStatement {
            index: 3,
            reason: "the reader stopped".to_string(),
        },
    ];
    let mut parse = SqlImporter
        .start(parse_input)
        .expect("this build reads the format");
    let heard = HeardStatements::default();
    let events = std::rc::Rc::clone(&heard.events);
    parse.watch_statements(Box::new(heard));
    let mut environment = TickingEnvironment {
        now_milliseconds: 0,
    };
    let parsed = loop {
        let mut slice = WorkSlice::new(&mut environment);
        match parse.advance(&mut slice).expect("the parse reads") {
            ImportStep::Finished(parsed) => break *parsed,
            ImportStep::Working { .. } => {}
        }
    };
    let names: Vec<&str> = parsed
        .schema
        .tables
        .iter()
        .map(|table| table.name.as_str())
        .collect();
    assert_eq!(names, vec!["a", "c"]);
    let warnings: Vec<(Option<u64>, &str)> = parsed
        .warnings
        .iter()
        .map(|warning| (warning.line, warning.message.as_str()))
        .collect();
    assert_eq!(
        warnings,
        vec![
            (
                Some(2),
                "This statement could not be read (it is nested too deeply to read here)"
            ),
            (
                Some(4),
                "This statement could not be read (the reader stopped)"
            ),
        ]
    );
    let skipped: Vec<(Option<u64>, &str)> = parsed
        .skipped
        .iter()
        .map(|skipped| (skipped.line, skipped.statement.as_str()))
        .collect();
    assert_eq!(
        skipped,
        vec![
            (Some(2), "CREATE TABLE b (id int)"),
            (Some(4), "CREATE TABLE d (id int)"),
        ]
    );
    // Only the statements read are heard, each one's start then its end.
    assert_eq!(
        *events.borrow(),
        vec!["starts 0", "ends", "starts 2", "ends"]
    );
}

#[test]
fn a_parse_with_no_failed_statements_reads_every_statement_as_before() {
    let text = "CREATE TABLE a (id int);\nCREATE TABLE b (id int);";
    let (watched, _) = parse_to_end(input(text, Some(Dialect::Mysql), None));
    let mut parse = SqlImporter
        .start(input(text, Some(Dialect::Mysql), None))
        .expect("this build reads the format");
    let heard = HeardStatements::default();
    let events = std::rc::Rc::clone(&heard.events);
    parse.watch_statements(Box::new(heard));
    let mut environment = TickingEnvironment {
        now_milliseconds: 0,
    };
    let parsed = loop {
        let mut slice = WorkSlice::new(&mut environment);
        if let ImportStep::Finished(parsed) = parse.advance(&mut slice).expect("the parse reads") {
            break *parsed;
        }
    };
    assert_eq!(Ok(parsed), watched);
    assert_eq!(
        *events.borrow(),
        vec!["starts 0", "ends", "starts 1", "ends"]
    );
}

#[test]
fn a_sqlite_trigger_is_one_statement_whatever_its_body_holds() {
    let trigger = "CREATE TEMP TRIGGER t AFTER INSERT ON a BEGIN\n  SELECT CASE WHEN new.id > 0 THEN 1 ELSE 0 END;\n  INSERT INTO b VALUES ('; END;');\nEND";
    let text = format!("{trigger};\nSELECT 1;");
    let statements = split_statements(&text, SqlFlavor::Sqlite);
    assert_eq!(lines(&statements), vec![1, 5]);
}

#[test]
fn a_sqlite_name_in_brackets_ends_at_the_first_bracket_and_hides_its_semicolon() {
    let statements = split_statements("SELECT [a;b], [it's] FROM c;", SqlFlavor::Sqlite);
    assert_eq!(statements.len(), 1);
    assert_eq!(statements[0].tokenizer_error, None);
    let names: Vec<&str> = statements[0]
        .tokens
        .iter()
        .filter_map(|token| match &token.token {
            Token::Word(word) if word.quote_style.is_some() => Some(word.value.as_str()),
            _ => None,
        })
        .collect();
    assert_eq!(names, vec!["a;b", "it's"]);
}

// AC: DB-10.6
#[test]
fn db_10_6_a_sqlite_type_is_every_word_before_a_constraint() {
    let imported = import_json(
        "CREATE TABLE main.sizes (\n  a UNSIGNED BIG INT NOT NULL,\n  b VARYING CHARACTER(255) DEFAULT \"x\",\n  c character varying (20) COLLATE NOCASE,\n  d SERIAL,\n  e \"Odd Type\"(3, 4) CHECK (e > 0),\n  key TEXT,\n  f\n);",
        Dialect::Sqlite,
    );
    assert_eq!(imported["schema"]["schemas"], json!([]));
    for (name, type_name, params) in [
        ("a", "unsigned big int", json!([])),
        ("b", "varying character", json!([255])),
        ("c", "character varying", json!([20])),
        ("d", "serial", json!([])),
        ("e", "odd type", json!([3, 4])),
        ("key", "text", json!([])),
        ("f", "blob", json!([])),
    ] {
        let read = column(&imported, name);
        assert_eq!(
            read["type"],
            json!({ "name": type_name, "params": params, "array_dims": 0 })
        );
        assert_eq!(read["unsigned"], json!(false));
        assert_eq!(read["auto_increment"], json!(false));
    }
    assert_eq!(
        column(&imported, "b")["default"],
        json!({ "kind": "string", "value": "x" })
    );
    assert_eq!(
        imported["warnings"],
        json!([{ "line": 8, "message": "Column sizes.f has no type; it was imported as blob, which SQLite treats the same" }])
    );
}

// AC: DB-10.6
#[test]
fn db_10_6_on_conflict_is_read_and_listed_as_not_kept() {
    let imported = import_json(
        "CREATE TABLE a (\n  id INTEGER PRIMARY KEY DESC ON CONFLICT ROLLBACK AUTOINCREMENT,\n  code TEXT NOT NULL ON CONFLICT ignore UNIQUE,\n  size INT,\n  UNIQUE (code, size) ON CONFLICT REPLACE,\n  CHECK (size > 0) ON CONFLICT FAIL\n);",
        Dialect::Sqlite,
    );
    assert_eq!(column(&imported, "id")["auto_increment"], json!(true));
    assert_eq!(column(&imported, "code")["unique"], json!(true));
    assert_eq!(
        imported["warnings"],
        json!([
            { "line": 2, "message": "Column a.id: ON CONFLICT ROLLBACK is not kept" },
            { "line": 3, "message": "Column a.code: ON CONFLICT IGNORE is not kept" },
            { "line": 5, "message": "a: ON CONFLICT REPLACE is not kept" },
            { "line": 6, "message": "a: ON CONFLICT FAIL is not kept" },
        ])
    );
}

// AC: DB-10.4
#[test]
fn db_10_4_importing_keeps_auto_increment_as_it_was() {
    for (definitions, is_counting) in [
        ("id INTEGER PRIMARY KEY AUTOINCREMENT", true),
        ("id INTEGER, PRIMARY KEY (id AUTOINCREMENT)", true),
        ("id INTEGER PRIMARY KEY", false),
        ("id INTEGER, PRIMARY KEY (id)", false),
    ] {
        let imported = import_json(&format!("CREATE TABLE a ({definitions});"), Dialect::Sqlite);
        let id = column(&imported, "id");
        assert_eq!(id["primary_key"], json!(true), "{definitions}");
        assert_eq!(id["auto_increment"], json!(is_counting), "{definitions}");
    }
}

#[test]
fn a_sqlite_statement_sqlparser_cannot_tokenize_is_still_skipped_alone() {
    let imported = import_json(
        "CREATE TABLE a (id INTEGER);\nCREATE TABLE b (id INTEGER DEFAULT 'open);",
        Dialect::Sqlite,
    );
    assert_eq!(
        imported["schema"]["tables"].as_array().map(Vec::len),
        Some(1)
    );
    assert_eq!(imported["skipped"][0]["line"], json!(2));
}

// AC: CO-20.5
#[test]
fn a_check_without_an_expression_is_left_out() {
    // sqlparser refuses the whole statement in the other dialects.
    for dialect in [Dialect::Sqlite, Dialect::Sqlserver] {
        let imported = import_json(
            "CREATE TABLE a (id int CHECK (), CHECK (( )), CHECK (id > 0));",
            dialect,
        );
        assert_eq!(column(&imported, "id")["checks"], json!([]));
        let checks = imported["schema"]["tables"][0]["checks"]
            .as_array()
            .expect("the checks");
        assert_eq!(checks.len(), 1);
        assert_eq!(checks[0]["expression"], json!("id > 0"));
    }
}

fn table_names(imported: &serde_json::Value) -> Vec<&str> {
    let tables = imported["schema"]["tables"].as_array().expect("tables");
    tables
        .iter()
        .filter_map(|table| table["name"].as_str())
        .collect()
}

// AC: IM-07.1
#[test]
fn im_07_1_the_partitioned_tables_of_a_dump_come_in_and_the_log_names_their_partitions() {
    let dumps = [
        (
            Dialect::Mysql,
            include_str!(
                "../../../../../apps/web/src/lib/core/ts-core/import/sql/fixtures/partitioned-tables/mysql.sql"
            ),
        ),
        (
            Dialect::Mariadb,
            include_str!(
                "../../../../../apps/web/src/lib/core/ts-core/import/sql/fixtures/partitioned-tables/mariadb.sql"
            ),
        ),
    ];
    for (dialect, text) in dumps {
        let imported = import_json(text, dialect);
        assert_eq!(
            table_names(&imported),
            [
                "alarms", "meters", "readings", "sessions", "tariffs", "tokens"
            ],
            "{dialect:?}"
        );
        assert_eq!(imported["skipped"], json!([]), "{dialect:?}");
        assert_eq!(
            imported["schema"]["tables"][2]["comment"],
            json!("One row per meter and day"),
            "{dialect:?}"
        );
        let partition_lines: Vec<usize> = text
            .lines()
            .enumerate()
            .filter(|(_, line)| line.contains(" PARTITION BY "))
            .map(|(index, _)| index + 1)
            .collect();
        let messages = [
            "Table alarms: its partitions p_old, p_new are not kept",
            "Table readings: its partitions p2024, p2025, p_later are not kept",
            "Table sessions: its partitions are not kept",
            "Table tariffs: its partitions p_brackets, p_plain are not kept",
            "Table tokens: its partitions are not kept",
        ];
        let expected: Vec<_> = partition_lines
            .iter()
            .zip(messages)
            .map(|(line, message)| json!({ "line": line, "message": message }))
            .collect();
        assert_eq!(expected.len(), 5, "{dialect:?}");
        assert_eq!(imported["warnings"], json!(expected), "{dialect:?}");
    }
}

// AC: IM-07.1
#[test]
fn im_07_1_a_table_with_many_partitions_names_the_first_ten() {
    let partitions: Vec<String> = (1..=12)
        .map(|number| format!("PARTITION p{number} VALUES LESS THAN ({number})"))
        .collect();
    let text = format!(
        "CREATE TABLE days (id int)\nPARTITION BY RANGE (id) ({});",
        partitions.join(", ")
    );
    assert_eq!(
        import_json(&text, Dialect::Mysql)["warnings"],
        json!([{
            "line": 2,
            "message": "Table days: its partitions p1, p2, p3, p4, p5, p6, p7, p8, p9, p10 and 2 more are not kept",
        }])
    );
}

// AC: IM-07.1
#[test]
fn im_07_1_the_included_columns_of_an_index_are_named_in_the_log() {
    let text = "CREATE TABLE orders (
  id integer,
  number text,
  \"Total\" numeric,
  placed_on date,
  CONSTRAINT orders_pkey PRIMARY KEY (id) INCLUDE (number),
  UNIQUE (number, placed_on) INCLUDE (id)
);
CREATE INDEX orders_placed_on ON orders USING btree (placed_on, id)
  INCLUDE (number, \"Total\") WHERE id > 0;";
    let imported = import_json(text, Dialect::Postgresql);
    assert_eq!(imported["skipped"], json!([]));
    let orders = &imported["schema"]["tables"][0];
    assert_eq!(orders["columns"][0]["primary_key"], json!(true));
    let part_counts: Vec<_> = orders["indexes"]
        .as_array()
        .expect("indexes")
        .iter()
        .map(|index| index["parts"].as_array().map(Vec::len))
        .collect();
    assert_eq!(part_counts, [Some(2), Some(2)]);
    assert_eq!(
        imported["warnings"],
        json!([
            { "line": 6, "message": "Index orders_pkey: INCLUDE (number) is not kept" },
            { "line": 7, "message": "Index on orders: INCLUDE (id) is not kept" },
            { "line": 10, "message": "Index orders_placed_on: INCLUDE (number, Total) is not kept" },
            { "line": 10, "message": "Index orders_placed_on only covers rows where id > 0; it was imported for every row" },
        ])
    );
}
