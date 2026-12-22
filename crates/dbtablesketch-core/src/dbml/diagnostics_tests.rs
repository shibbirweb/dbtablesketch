//! What a DBML text's errors and notices say and where they stand.

use std::time::{Duration, Instant};

use super::diagnostics::{Diagnostic, Severity, diagnose, line_and_column};
use super::mapping::map_to_schema;
use super::mapping_tests::valid_fixtures;
use super::parser::parse;
use super::syntax_kind::ALL_KINDS;
use super::syntax_tests::{fixture_texts, random_texts};
use crate::model::Dialect;

/// Words of a grammar that no person should have to know.
const FORBIDDEN_WORDS: &[&str] = &[
    "token",
    "identifier",
    "endpoint",
    "node",
    "syntax",
    "newline",
    "whitespace",
    "unterminated",
];

fn diagnostics_in(source: &str, dialect: Dialect) -> Vec<Diagnostic> {
    let parsed = parse(source);
    let mapped = map_to_schema(&parsed, dialect);
    let diagnostics = diagnose(source, &parsed, &mapped, dialect);
    let problem_kinds = parsed
        .problems
        .iter()
        .map(|problem| format!("{:?}", problem.kind))
        .chain(
            mapped
                .problems
                .iter()
                .map(|problem| format!("{:?}", problem.kind)),
        );
    // One plain word such as `Table` is also what DBML and people call the thing.
    let code_names: Vec<String> = ALL_KINDS
        .iter()
        .map(|kind| format!("{kind:?}"))
        .chain(problem_kinds)
        .filter_map(|name| name.split([' ', '{']).next().map(str::to_owned))
        .filter(|name| name != "TableGroup")
        .filter(|name| name.chars().filter(char::is_ascii_uppercase).count() > 1)
        .collect();
    for Diagnostic { message, .. } in &diagnostics {
        let lower_case_message = message.to_lowercase();
        for forbidden_word in FORBIDDEN_WORDS {
            assert!(!lower_case_message.contains(forbidden_word), "{message}");
        }
        for code_name in &code_names {
            assert!(!message.contains(code_name.as_str()), "{message}");
        }
    }
    diagnostics
}

/// Each diagnostic as `line:column error message`.
fn told_in(source: &str, dialect: Dialect) -> Vec<String> {
    diagnostics_in(source, dialect)
        .into_iter()
        .map(|diagnostic| {
            let (line, column) = line_and_column(source, diagnostic.from);
            let severity = match diagnostic.severity {
                Severity::Error => "error",
                Severity::Notice => "notice",
            };
            format!("{line}:{column} {severity} {}", diagnostic.message)
        })
        .collect()
}

fn told(source: &str) -> Vec<String> {
    told_in(source, Dialect::Postgresql)
}

/// The text of a fixture by its file name.
fn fixture(file_name: &str) -> String {
    fixture_texts()
        .into_iter()
        .find(|(path, _)| std::path::Path::new(path).ends_with(file_name))
        .map(|(_, text)| text)
        .unwrap_or_else(|| panic!("no fixture {file_name}"))
}

/// The source text each diagnostic points at.
fn marked_texts(source: &str) -> Vec<String> {
    let units: Vec<u16> = source.encode_utf16().collect();
    diagnostics_in(source, Dialect::Postgresql)
        .iter()
        .map(|diagnostic| {
            String::from_utf16(&units[diagnostic.from as usize..diagnostic.to as usize])
                .expect("whole characters")
        })
        .collect()
}

/// Tables `a` and `b` with a column `x` on lines 1 and 2, then `rest` from line 3.
fn with_two_tables(rest: &str) -> String {
    format!("Table a {{ x int }}\nTable b {{ x int }}\n{rest}\n")
}

// AC: CM-05.1
#[test]
fn every_invalid_fixture_has_its_messages() {
    let expected: &[(&str, &[&str])] = &[
        (
            "invalid-missing-brace.dbml",
            &["1:1 error Table users has no closing }."],
        ),
        (
            "invalid-unknown-setting.dbml",
            &[
                "2:15 error \"shiny\" is no setting of a column. Use pk, primary key, null, not \
                 null, unique, increment, default, check, ref or note.",
            ],
        ),
        (
            "invalid-ref-missing-table.dbml",
            &[
                "10:22 error There is no table \"user\". Did you mean \"users\"?",
                "11:6 error There is no table \"comments\".",
            ],
        ),
        (
            "invalid-ref-missing-column.dbml",
            &["10:12 error Table \"posts\" has no column \"author_id\"."],
        ),
        (
            "invalid-duplicate-table.dbml",
            &[
                "9:7 error Table \"sales.orders\" is already defined on line 1.",
                "13:7 error Table \"public.orders\" is already defined on line 5.",
            ],
        ),
        (
            "invalid-duplicate-column.dbml",
            &["4:3 error Column \"email\" is already defined on line 3."],
        ),
        (
            "invalid-unclosed-string.dbml",
            &["3:24 error This text has no closing quote (')."],
        ),
        (
            "invalid-stray-character.dbml",
            &["3:3 error This line cannot be read."],
        ),
    ];
    for (file_name, messages) in expected {
        assert_eq!(told(&fixture(file_name)), *messages, "{file_name}");
    }
    let invalid_fixture_count = fixture_texts()
        .iter()
        .filter(|(path, _)| path.contains("invalid-"))
        .count();
    // The one with three broken blocks has its own test.
    assert_eq!(invalid_fixture_count, expected.len() + 1);
}

// AC: CM-05.2
#[test]
fn three_broken_blocks_give_three_errors() {
    assert_eq!(
        told(&fixture("invalid-three-broken-blocks.dbml")),
        [
            "2:1 error Table users has no closing }.",
            "13:3 error This line cannot be read.",
            "23:10 error This [ has no closing ].",
        ]
    );
}

// AC: CM-05.1
#[test]
fn mistakes_of_the_grammar_say_what_to_write() {
    let cases: &[(&str, &[&str])] = &[
        (
            "Table a {\n  x int\n",
            &["1:1 error Table a has no closing }."],
        ),
        (
            "Table a {\n  x int\n  indexes {\n    x\n}\n",
            &["1:1 error Table a has no closing }."],
        ),
        (
            "Table a {\n  x decimal(10, 2\n}",
            &["2:12 error This ( has no closing )."],
        ),
        ("Table a\n", &["1:1 error Table a has no opening {."]),
        (
            "Ref a_b\n",
            &[
                "1:1 error This relationship has no columns. Write for example \"Ref: \
                 posts.user_id > users.id\".",
            ],
        ),
        (
            "Table {\n  x int\n}",
            &["1:1 error A name is missing after \"Table\"."],
        ),
        (
            "Table a {\n  email\n  \"full name\"\n}",
            &[
                "2:3 error Column \"email\" needs a type, for example \"email text\".",
                "3:3 error Column \"full name\" needs a type, for example \"full name\" text.",
            ],
        ),
        (
            "Table a {\n  x int [default: ]\n}",
            &["2:10 error \"default\" needs a value after its colon."],
        ),
        (
            "Table a {\n  x int\n  Note:\n}",
            &["3:3 error This note needs a text in quotes, for example 'Every order'."],
        ),
        (
            "Ref: a.x\n",
            &[
                "1:6 error \"a.x\" is linked to nothing. Write a sign and the other column after \
                 it, for example \"> users.id\".",
            ],
        ),
        (
            "Ref: a.x >\n",
            &["1:6 error A column is missing after \"a.x >\". Write for example \"users.id\"."],
        ),
        ("}\n", &["1:1 error This } closes nothing."]),
        (
            "Table a {\n  x int [note: \"open]\n}",
            &["2:16 error This text has no closing quote (\")."],
        ),
        (
            "Table a {\n  x int [note: '''open\n}\n",
            &["2:16 error This text has no closing quotes (''')."],
        ),
        (
            "Table a {\n  x int [default: `now()]\n}\n",
            &["2:19 error This expression has no closing `."],
        ),
        (
            "Table a {\n  x int\n}\n/* open\n",
            &["4:1 error This comment has no closing */."],
        ),
        (
            "Tabel users {\n  id int\n}",
            &["1:1 error \"Tabel\" is no block DBML knows. Did you mean \"Table\"?"],
        ),
        (
            "Trigger t {\n}",
            &[
                "1:1 error \"Trigger\" is no block DBML knows. Use Table, TableGroup, Enum, Ref, \
                 Note, Records or Project.",
            ],
        ),
        ("= 3\n", &["1:1 error This line cannot be read."]),
        (
            "Table a {\n  x int [pk] oops\n}",
            &["2:14 error This text does not belong here."],
        ),
    ];
    for (source, messages) in cases {
        assert_eq!(told(source), *messages, "{source}");
    }
}

// AC: CM-05.1
#[test]
fn names_that_mean_nothing_or_two_things_are_errors() {
    let cases: &[(&str, &[&str])] = &[
        (
            "Ref: a.x > c.x\nRef: a.z > b.x",
            &[
                "3:12 error There is no table \"c\".",
                "4:8 error Table \"a\" has no column \"z\".",
            ],
        ),
        (
            "Ref: a.(x, z, q) > sales.b.(x, x, x)",
            &[
                "3:12 error Table \"a\" has no column \"z\".",
                "3:15 error Table \"a\" has no column \"q\".",
                "3:20 error There is no table \"sales.b\".",
            ],
        ),
        (
            "Ref: x > b.x",
            &[
                "3:6 error \"x\" needs a table and a column with a dot between them, for example \
                 \"users.id\".",
            ],
        ),
        (
            "Ref: a.() > b.()",
            &[
                "3:6 error This side of the relationship names no column. Write them between the \
                 parentheses.",
                "3:13 error This side of the relationship names no column. Write them between \
                 the parentheses.",
            ],
        ),
        (
            "Ref: a.(x, x) > b.x",
            &[
                "3:6 error The two sides of this relationship have 2 and 1 columns; they need the \
                 same number.",
            ],
        ),
        (
            "Table c {\n mailing int [ref: > a.y]\n email int\n indexes {\n  emal\n  a.email\n  ()\n }\n}",
            &[
                "4:24 error Table \"a\" has no column \"y\".",
                "7:3 error Table \"c\" has no column \"emal\". Did you mean \"email\"?",
                "8:3 error Table \"c\" has no column \"a.email\".",
                "9:3 error This index names no column. Write at least one between the \
                 parentheses.",
            ],
        ),
        (
            "TableGroup g {\n a\n c\n}\nTableGroup g {\n}",
            &[
                "5:2 error There is no table \"c\".",
                "7:12 error Table group \"g\" is already defined on line 3.",
            ],
        ),
        (
            "Enum e {\n new\n old\n new\n}\nEnum public.e {\n}",
            &[
                "6:2 error Value \"new\" is already defined on line 4.",
                "8:6 error Enum \"public.e\" is already defined on line 3.",
            ],
        ),
        (
            "Table c as t {\n}\nTable d as t {\n}\nTable e as b {\n}\nTable f as f {\n}",
            &[
                "5:12 error Alias \"t\" is already defined on line 3.",
                "7:12 error Alias \"b\" is already the name of the table on line 2.",
            ],
        ),
        (
            "Table \"\" {\n}\nTable c {\n \"\" int\n}",
            &[
                "3:7 error A name cannot be empty.",
                "6:2 error A name cannot be empty.",
            ],
        ),
        (
            "Table c {\n x int\n indexes {\n  ``\n  x [name: '']\n }\n checks {\n  ``\n }\n}",
            &[
                "6:3 error This expression is empty. Write SQL between the backticks.",
                "7:12 error A name cannot be empty.",
                "10:3 error This expression is empty. Write SQL between the backticks.",
            ],
        ),
        (
            "Project p {\n}\nProject q {\n}",
            &["5:1 error The project is already defined on line 3."],
        ),
    ];
    for (rest, messages) in cases {
        assert_eq!(told(&with_two_tables(rest)), *messages, "{rest}");
    }
}

// AC: CM-05.1
#[test]
fn records_that_do_not_fit_are_errors() {
    let cases: &[(&str, &[&str])] = &[
        (
            "Records c(x) {\n 1\n}",
            &["3:9 error There is no table \"c\"."],
        ),
        (
            "Records a {\n 1\n}",
            &[
                "3:1 error These records need the names of their columns, for example \"Records \
                 users(id, name)\".",
            ],
        ),
        (
            "Records a(x, y, x) {\n 1, 2, 3\n}",
            &[
                "3:14 error Table \"a\" has no column \"y\".",
                "3:17 error This column is named twice.",
            ],
        ),
        (
            "Records a(x) {\n 1, 'two', 3\n 1,\n}",
            &["4:5 error This row has 3 values for 1 column."],
        ),
        (
            "Records a(x) {\n 1e999\n #fff\n}",
            &[
                "4:2 error This number is too large.",
                "5:2 error This value cannot be read. Write a text in quotes, a number, true, \
                 false, null or SQL in backticks.",
            ],
        ),
    ];
    for (rest, messages) in cases {
        assert_eq!(told(&with_two_tables(rest)), *messages, "{rest}");
    }
}

// AC: CM-05.1
#[test]
fn settings_that_cannot_be_used_are_errors() {
    let action_choices = "Use cascade, restrict, set null, set default or no action.";
    let cases = [
        (
            "Ref: a.x > b.x [delete: cascde]",
            format!("3:25 error \"cascde\" is no action. {action_choices}"),
        ),
        (
            "Ref [update: set nul] {\n a.x > b.x\n}",
            format!("3:14 error \"set nul\" is no action. {action_choices}"),
        ),
        (
            "Table c [headercolor: #12345] {\n}",
            "3:23 error \"#12345\" is no color. Use 3 or 6 hex digits, for example #3498DB."
                .to_owned(),
        ),
        (
            "Note n [color: red] {\n 'text'\n}",
            "3:16 error \"red\" is no color. Use 3 or 6 hex digits, for example #3498DB."
                .to_owned(),
        ),
        (
            "Table c {\n x int [default: 1e999]\n}",
            "4:18 error This number is too large.".to_owned(),
        ),
        (
            "Table c {\n x int [default: now]\n}",
            "4:18 error The default \"now\" needs quotes or backticks. Write 'now' for a text or \
             `now` for SQL."
                .to_owned(),
        ),
        (
            "Table c {\n x int [default: #fff]\n}",
            "4:18 error \"default\" needs a text in quotes, a number, true, false, null or SQL \
             in backticks, for example \"default: 'new'\"."
                .to_owned(),
        ),
        (
            "Table c {\n x int [uniqe]\n}",
            "4:9 error \"uniqe\" is no setting of a column. Did you mean \"unique\"?".to_owned(),
        ),
        (
            "Table c {\n x int [pk: true]\n}",
            "4:9 error \"pk\" takes no value. Write only \"pk\".".to_owned(),
        ),
        (
            "Table c {\n x int [note]\n}",
            "4:9 error \"note\" needs a text in quotes, for example \"note: 'Every order'\"."
                .to_owned(),
        ),
        (
            "Table c {\n x int [ref: a.x]\n}",
            "4:14 error \"ref\" needs a sign and the other column, for example \"ref: > \
             users.id\"."
                .to_owned(),
        ),
        (
            "Table c {\n x int [check: 'x > 0']\n}",
            "4:16 error \"check\" needs SQL in backticks, for example \"check: `price > 0`\"."
                .to_owned(),
        ),
        (
            "Table c {\n x int [check: ``]\n}",
            "4:16 error This expression is empty. Write SQL between the backticks.".to_owned(),
        ),
        (
            "Table c {\n x int\n indexes {\n  x [desc]\n }\n}",
            "6:6 error The order of a column stands inside parentheses, for example \
             \"(created_at [desc])\"."
                .to_owned(),
        ),
        (
            "Enum e [shiny] {\n}",
            "3:9 error \"shiny\" is no setting of an enum. Use note.".to_owned(),
        ),
    ];
    for (rest, message) in cases {
        assert_eq!(told(&with_two_tables(rest)), [message], "{rest}");
    }
}

// AC: CM-05.3
#[test]
fn what_the_model_holds_is_no_error() {
    let cases = [
        "Table users as U {\n id int [pk]\n boss int\n}\nRef: U.boss > U.id",
        "Table t {\n a varchar [default: 'a long text']\n}",
        "Table t {\n a int [default: null]\n b int [not null, default: null]\n}",
        "Table t {\n a int [check: `a > 0`, check: `a < 9`]\n}",
        "Table t {\n a int\n indexes {\n  `lower(a)`\n  `upper(a)`\n }\n}",
        "Table t {\n a int [pk]\n indexes {\n  a [pk]\n }\n}",
        "Table t {\n a int\n indexes {\n  a [unique, type: btree]\n }\n}",
        "Enum sales.status {\n new\n}\nTable t {\n a status\n}",
        "Enum status {\n new\n}\nTable t {\n a status [default: 'old']\n b status [default: status.gone]\n}",
        "Table t {\n a int\n b text [ref: > t.a]\n}",
        "Table t {\n a int\n b int\n records (a, b) {\n  1\n  , 2\n  3, 4,\n }\n}",
        "Table t [note: 'One', note: 'Two'] {\n a int [unique, unique]\n}",
        "Table t {\n}",
        "Table a.t {\n}\nTable b.t {\n}\nTable t {\n}",
        "Table t {\n a no_such_type(1, 'x')[]\n}",
    ];
    for source in cases {
        assert_eq!(told(source), Vec::<String>::new(), "{source}");
    }
}

// AC: CM-05.3
#[test]
fn valid_fixtures_have_no_error() {
    for (name, source) in valid_fixtures() {
        let errors: Vec<String> = diagnostics_in(&source, Dialect::Postgresql)
            .into_iter()
            .filter(|diagnostic| diagnostic.severity == Severity::Error)
            .map(|diagnostic| diagnostic.message)
            .collect();
        // A member named like a keyword, without a table of that name.
        let expected: &[&str] = match name.as_str() {
            "header-forms" => &["There is no table \"note\"."],
            _ => &[],
        };
        assert_eq!(errors, expected, "{name}");
    }
    // Our writer writes the name of a column that is gone, in an index and a relationship.
    assert_eq!(
        told(&fixture("every-branch-schema.dbml")),
        [
            "17:30 error Table \"sales.orders\" has no column \"c-gone\".",
            "30:81 error Table \"sales.orders\" has no column \"c-gone\".",
        ]
    );
}

// AC: CM-05.6
#[test]
fn what_the_diagram_does_not_show_yet_is_a_notice() {
    let source = fixture("later-blocks.dbml");
    let places = [
        "1:1", "6:1", "7:1", "11:1", "12:1", "14:1", "21:15", "21:35", "23:3", "24:18", "27:1",
        "33:1", "34:1", "35:1", "39:1", "43:1",
    ];
    let expected = places.map(|place| format!("{place} notice Not shown on the diagram yet"));
    assert_eq!(told(&source), expected);
    let marked = marked_texts(&source);
    assert_eq!(marked[2], "use {");
    assert_eq!(marked[6], "owner: 'data-team'");
    assert_eq!(marked[8], "~timestamps");
    let schema = map_to_schema(&parse(&source), Dialect::Postgresql).schema;
    assert_eq!((schema.tables.len(), schema.enums.len()), (1, 1));

    let settings_and_lines = "Project p {\n owner: 'me'\n}\nTable t {\n a int [example: 5]\n team: 'x'\n}\n\
         Ref [inactive]: t.a > t.a";
    let expected = ["2:2", "5:9", "6:2", "8:6"]
        .map(|place| format!("{place} notice Not shown on the diagram yet"));
    assert_eq!(told(settings_and_lines), expected);
}

// AC: CM-03.8
#[test]
fn another_database_type_is_a_notice() {
    let project =
        |database_type: &str| format!("Project p {{\n  database_type: {database_type}\n}}");
    let same_dialect = [
        ("'PostgreSQL'", Dialect::Postgresql),
        ("postgres", Dialect::Postgresql),
        ("'Postgres 16'", Dialect::Postgresql),
        ("'my-sql'", Dialect::Mysql),
        ("'MySQL 8.0'", Dialect::Mysql),
        ("'MariaDB'", Dialect::Mariadb),
        ("'mssql'", Dialect::Sqlserver),
        ("'SQL Server'", Dialect::Sqlserver),
        ("SQL Server", Dialect::Sqlserver),
        ("'Microsoft SQL Server'", Dialect::Sqlserver),
        ("'sqlite3'", Dialect::Sqlite),
    ];
    for (database_type, dialect) in same_dialect {
        let source = project(database_type);
        assert_eq!(told_in(&source, dialect), Vec::<String>::new(), "{source}");
    }
    for database_type in ["'PostgreSQL'", "'MariaDB'", "'Oracle'", "''"] {
        assert_eq!(
            told_in(&project(database_type), Dialect::Mysql),
            ["2:18 notice This diagram is MySQL. Change the dialect in Diagram settings.",],
            "{database_type}"
        );
    }
}

#[test]
fn what_the_diagram_changes_is_a_notice() {
    let cases: &[(&str, &[&str])] = &[
        (
            "TableGroup g {\n a\n a\n}\nTableGroup h {\n b\n a\n}",
            &["9:2 notice Table \"a\" is already in the group \"g\" and stays there."],
        ),
        (
            "Ref: a.x > b.x\nRef: b.x < a.x",
            &[
                "4:6 notice Line 3 links the same columns, so the diagram shows only that \
                 relationship.",
            ],
        ),
        (
            "Ref: c.x > a.x\nTable c {\n x int [ref: > a.x]\n}",
            &[
                "3:6 notice Line 5 links the same columns, so the diagram shows only that \
                 relationship.",
            ],
        ),
        (
            "Note n [color: #fff] {\n 'text'\n}",
            &["3:16 notice Sticky note colors are not read from the code yet."],
        ),
    ];
    for (rest, messages) in cases {
        assert_eq!(told(&with_two_tables(rest)), *messages, "{rest}");
    }
}

// AC: CM-05.1
#[test]
fn one_mistake_gives_one_message() {
    let cases: &[(&str, &[&str])] = &[
        // The relationship's table can be in the broken block.
        (
            "Tabel users {\n id int\n}\nTable posts {\n id int [ref: > users.id]\n}",
            &["1:1 error \"Tabel\" is no block DBML knows. Did you mean \"Table\"?"],
        ),
        // Other problems stay, except on the broken line.
        (
            "Table t {\n a int [shiny, note: 'open]\n b int [shine]\n b int\n}",
            &[
                "2:22 error This text has no closing quote (').",
                "3:9 error \"shine\" is no setting of a column. Use pk, primary key, null, not \
                 null, unique, increment, default, check, ref or note.",
                "4:2 error Column \"b\" is already defined on line 3.",
            ],
        ),
        // A setting on a line of its own in a list that never closes.
        (
            "Table t {\n a int [\n  pk\n b int\n}",
            &["2:8 error This [ has no closing ]."],
        ),
        (
            "Table t {\n a int [pk,\n  NOT NULL\n}",
            &["2:8 error This [ has no closing ]."],
        ),
    ];
    for (source, messages) in cases {
        assert_eq!(told(source), *messages, "{source}");
    }
}

// AC: CM-05.1
#[test]
fn places_count_in_utf16_units() {
    // Letters of two, three and four bytes; the last takes two units.
    for line_end in ["\n", "\r\n"] {
        let source = [
            "Table é {",
            " 注 int [note: '🙂', shiny]",
            "}",
            "/* 🙂 */ Ref: é.注 > é.gone",
            "",
        ]
        .join(line_end);
        let places: Vec<String> = told(&source)
            .iter()
            .filter_map(|told| told.split(' ').next().map(str::to_owned))
            .collect();
        assert_eq!(places, ["2:21", "4:23"]);
        assert_eq!(marked_texts(&source), ["shiny", "gone"]);
        let before_marked = source.split("shiny").next().expect("a start");
        let from = diagnostics_in(&source, Dialect::Mysql)[0].from;
        assert_eq!(from as usize, before_marked.encode_utf16().count());
    }
    assert_eq!(line_and_column("", 0), (1, 1));
    assert_eq!(line_and_column("a\r\nb", 3), (2, 1));
    assert_eq!(line_and_column("a\nb", 99), (2, 2));
}

#[test]
fn a_message_stays_short_and_on_one_line() {
    let source = format!(
        "Ref: \"a\\nb{}\".x > t.x\nTable t {{\n x int\n}}",
        "c".repeat(500)
    );
    let messages = told(&source);
    assert_eq!(messages.len(), 1);
    assert!(messages[0].contains("\"a bccc"), "{}", messages[0]);
    assert!(messages[0].ends_with("ccc...\"."), "{}", messages[0]);
    assert!(messages[0].len() < 120, "{}", messages[0]);
}

/// Every diagnostic of `source` has a place in it, in order.
fn assert_places_are_in(source: &str) {
    let parsed = parse(source);
    let mapped = map_to_schema(&parsed, Dialect::Postgresql);
    let length = source.encode_utf16().count() as u32;
    let mut previous_from = 0;
    for diagnostic in diagnose(source, &parsed, &mapped, Dialect::Postgresql) {
        assert!(diagnostic.from <= diagnostic.to, "{source:?}");
        assert!(diagnostic.to <= length, "{source:?}");
        assert!(previous_from <= diagnostic.from, "{source:?}");
        previous_from = diagnostic.from;
    }
}

// AC: CM-05.1
#[test]
fn every_prefix_of_a_fixture_has_places_in_the_text() {
    const THREAD_COUNT: usize = 4;
    let texts = fixture_texts();
    // The prefixes of one long text are most of the work, so each thread takes every fourth.
    std::thread::scope(|scope| {
        for thread_position in 0..THREAD_COUNT {
            let texts = &texts;
            scope.spawn(move || {
                for (_, text) in texts {
                    let prefix_ends = text
                        .char_indices()
                        .map(|(offset, _)| offset)
                        .chain([text.len()]);
                    for prefix_end in prefix_ends.skip(thread_position).step_by(THREAD_COUNT) {
                        assert_places_are_in(&text[..prefix_end]);
                    }
                }
            });
        }
    });
}

// AC: CM-05.1
#[test]
fn random_texts_have_places_in_the_text() {
    for text in random_texts() {
        assert_places_are_in(&text);
    }
}

#[test]
fn the_time_grows_with_the_number_of_errors() {
    const TABLE_COUNT: usize = 2000;
    let source: String = (0..TABLE_COUNT)
        .map(|position| {
            format!("Table table_{position} {{\n  id int [ref: > tabel_{position}.id]\n}}\n")
        })
        .collect();
    let start = Instant::now();
    let parsed = parse(&source);
    let mapped = map_to_schema(&parsed, Dialect::Postgresql);
    let diagnostics = diagnose(&source, &parsed, &mapped, Dialect::Postgresql);
    let duration = start.elapsed();
    assert_eq!(diagnostics.len(), TABLE_COUNT);
    // Wide on purpose: a debug build on a busy machine takes well under a tenth of it.
    assert!(duration < Duration::from_secs(10), "{duration:?}");
}
