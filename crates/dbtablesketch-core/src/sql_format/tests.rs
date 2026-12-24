//! The two promises of TL-01.4 over every fixture, every SQL file of the importer and hard cases:
//! the same tokens as the importer's scan finds, and the same text when formatted again. The
//! expected outputs are in `tests/sql_format_fixtures.rs`.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::{Value, json};

use super::{
    SqlFormatCase, SqlFormatIndent, SqlFormatLogicalOperators, SqlFormatOptions,
    SqlFormatSemicolon, SqlFormatStyle, SqlToFormat, format_sql,
};
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::import::sql::{flavor_of_dialect, scanned_token_texts};
use crate::import::{LARGEST_IMPORT_BYTES, text_of};
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};

/// The option sets that change the layout or the case the most.
fn option_sets() -> Vec<SqlFormatOptions> {
    let defaults = SqlFormatOptions::default();
    vec![
        defaults,
        SqlFormatOptions {
            style: SqlFormatStyle::Tabular,
            indent: SqlFormatIndent::Tab,
            semicolon: SqlFormatSemicolon::OwnLine,
            blank_lines: 0,
            width: 0,
            ..defaults
        },
        SqlFormatOptions {
            spaces_around_operators: false,
            logical_operators: SqlFormatLogicalOperators::Before,
            width: 1000,
            blank_lines: 3,
            ..defaults
        },
        SqlFormatOptions {
            keyword_case: SqlFormatCase::Upper,
            type_case: SqlFormatCase::Lower,
            function_case: SqlFormatCase::Upper,
            identifier_case: SqlFormatCase::Lower,
            width: 20,
            ..defaults
        },
        SqlFormatOptions {
            keyword_case: SqlFormatCase::Lower,
            type_case: SqlFormatCase::Upper,
            function_case: SqlFormatCase::Lower,
            identifier_case: SqlFormatCase::Upper,
            style: SqlFormatStyle::Tabular,
            logical_operators: SqlFormatLogicalOperators::Before,
            ..defaults
        },
    ]
}

fn format(text: &str, dialect: Dialect, options: SqlFormatOptions) -> String {
    format_sql(&SqlToFormat {
        text: text.to_string(),
        dialect,
        options,
    })
    .unwrap_or_else(|failure| panic!("the text formats: {failure:?}\n{text}"))
}

/// Every character but white space.
fn characters(text: &str) -> String {
    text.chars()
        .filter(|character| !character.is_whitespace())
        .collect()
}

fn check_promises(name: &str, text: &str, dialect: Dialect) {
    let flavor = flavor_of_dialect(dialect);
    let scanned = scanned_token_texts(text, flavor);
    for options in option_sets() {
        let formatted = format(text, dialect, options);
        let is_as_written = options.keyword_case == SqlFormatCase::AsWritten;
        let (before, after) = (characters(text), characters(&formatted));
        if is_as_written {
            assert!(before == after, "{name} keeps every character: {options:?}");
        } else {
            assert!(before.eq_ignore_ascii_case(&after), "{name}: {options:?}");
        }
        let scanned_after = scanned_token_texts(&formatted, flavor);
        let mut pairs = scanned.iter().zip(&scanned_after);
        let difference = pairs.find(|(token, token_after)| token != token_after);
        assert_eq!(
            difference, None,
            "{name} keeps its tokens: {options:?}\n{formatted}"
        );
        assert_eq!(scanned.len(), scanned_after.len(), "{name}: {options:?}");
        let again = format(&formatted, dialect, options);
        if again != formatted {
            let differs = formatted
                .lines()
                .zip(again.lines())
                .enumerate()
                .find(|(_, (one, two))| one != two);
            panic!("{name} formats differently the second time: {options:?}\n{differs:?}");
        }
    }
}

/// SQL that a formatter breaks easily, by dialect.
const HARD_CASES: &[(Dialect, &str)] = &[
    (
        Dialect::Postgresql,
        "select a - -1, a-(-b), - - 2, a @> -1, a=-1, b!=-2, c||'x', d->>'k'",
    ),
    (
        Dialect::Postgresql,
        "select 'one'\n  'two', 'x' -- why\n, e'a\\'b', U&'d', $tag$ ; $$ ' $tag$ from t;",
    ),
    (
        Dialect::Postgresql,
        "/* a /* nested */ -- ; */ select 1 /* one\n  two */ , /* three */ 2; -- last",
    ),
    (
        Dialect::Postgresql,
        "COPY t (a, b) FROM stdin; \n1\t  2\n\n;\n\\.\n\nselect 1;\\d t",
    ),
    (
        Dialect::Postgresql,
        "\\connect shop\n\\set x 1\nselect x.y::int[], array[1,2][1], :'v', :name, a::numeric(10,2) from t",
    ),
    (
        Dialect::Postgresql,
        "create function f() returns int as $$\nbegin\n  return 1;\nend\n$$ language plpgsql; select (((1",
    ),
    (
        Dialect::Postgresql,
        "select 1)) as b, case when a then b; select case x end end end;;;\n;",
    ),
    (
        Dialect::Mysql,
        "delimiter //\ncreate procedure p() begin select 1; -- x\n  select 2; end//\ndelimiter ;\nselect 1",
    ),
    (
        Dialect::Mysql,
        "/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`%`*/ /*!50003 TRIGGER t BEFORE INSERT ON a FOR EACH ROW BEGIN SET @x=1; END */;;",
    ),
    (
        Dialect::Mysql,
        "/*!999999\\- sandbox */ select 5--3, @a:=1, @@x, \"a\\\"b\", 'it\\'s' # note\n, 'u'@'%';",
    ),
    (
        Dialect::Mariadb,
        "create table t(a int /*M!100301 COMPRESSED*/, b int) /*!40100 DEFAULT CHARSET=utf8*/;",
    ),
    (
        Dialect::Sqlserver,
        "SELECT id, go FROM t\nGO 5 -- five\nSELECT 1; GO\nupdate t set a=1 where b=2\nGO",
    ),
    (
        Dialect::Sqlserver,
        "UPDATE t\nSET a = CASE\nWHEN 1=1 THEN 2\nELSE 3\nEND\nIF 1=1\nBEGIN\nDROP TABLE x\nEND\nELSE PRINT N'no'",
    ),
    (
        Dialect::Sqlserver,
        ":setvar x y\nCREATE PROC p AS\n  SELECT 1;\n\n\n  SELECT [a]]b], #t.x, @v += 1\nGO\nCREATE VIEW v AS SELECT 1 a; -- v\nGO",
    ),
    (
        Dialect::Sqlite,
        "CREATE TRIGGER r AFTER INSERT ON a BEGIN UPDATE b SET c=1; SELECT CASE WHEN 1 THEN 2 END; END; select [a b], \"c\", `d`",
    ),
    (
        Dialect::Mysql,
        "sélect, ÅNGSTRÖM, 名前 , '名前', a.select, select.b from `select`",
    ),
    (Dialect::Mysql, ""),
    (Dialect::Mysql, " \n\t"),
    (Dialect::Mysql, "-- only a comment"),
];

// AC: TL-01.4
#[test]
fn hard_cases_keep_their_tokens_and_format_the_same_twice() {
    for (dialect, text) in HARD_CASES {
        check_promises(text, text, *dialect);
    }
}

/// Pieces that say something to a layout, a scan or a tokenizer.
const PIECES: &[&str] = &[
    "select",
    "from",
    "where",
    "and",
    "or",
    "between",
    "case",
    "when",
    "then",
    "else",
    "end",
    "insert into",
    "values",
    "update",
    "set",
    "delete",
    "join",
    "left",
    "on",
    "order by",
    "group",
    "create table",
    "alter table",
    "add",
    "drop",
    "with",
    "as",
    "union all",
    "limit",
    "go",
    "begin",
    "if",
    "exec",
    "primary key",
    "key",
    "varchar(10)",
    "int",
    "count(*)",
    "count",
    "a",
    "b.c",
    "t1",
    "\"q n\"",
    "'text'",
    "'it''s'",
    "1",
    "2.5",
    "(",
    ")",
    "(",
    ")",
    ",",
    ",",
    ";",
    ";",
    "=",
    "-",
    "+",
    "*",
    "/",
    "<",
    ">",
    "<>",
    "||",
    "%",
    ".",
    "::",
    ":",
    "@@x",
    "@v",
    "[1]",
    "?",
    "$1",
    "-- note\n",
    "/* one */",
    "/* two\nlines */",
    "/*!40101 x */",
    "&",
    "|",
    "!",
    "~",
    "$$ d ; $$",
];

/// Operators only PostgreSQL has; a lone `@` is nothing in the other dialects.
const POSTGRESQL_PIECES: &[&str] = &[
    "@>", "<@", "&&", "@@", "?|", "!~*", "~", "<->", "->", "->>", "#>>",
];

/// A small generator of numbers, the same ones every run.
struct Numbers(u64);

impl Numbers {
    fn next_below(&mut self, limit: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        usize::try_from(self.0 % limit as u64).expect("a small number")
    }
}

// AC: TL-01.4
#[test]
fn texts_put_together_at_random_keep_their_tokens_and_format_the_same_twice() {
    let dialects = [
        Dialect::Mysql,
        Dialect::Mariadb,
        Dialect::Postgresql,
        Dialect::Sqlserver,
        Dialect::Sqlite,
    ];
    std::thread::scope(|scope| {
        for (number, dialect) in dialects.into_iter().enumerate() {
            scope.spawn(move || {
                let mut numbers = Numbers(0x9e37_79b9_7f4a_7c15 + number as u64);
                let mut checked = 0;
                let mut pieces = PIECES.to_vec();
                if dialect == Dialect::Postgresql {
                    pieces.extend(POSTGRESQL_PIECES);
                }
                for _ in 0..TEXTS_PER_DIALECT {
                    let mut text = String::new();
                    for _ in 0..2 + numbers.next_below(24) {
                        text.push_str(pieces[numbers.next_below(pieces.len())]);
                        text.push_str([" ", " ", " ", "\n", "\n  ", ""][numbers.next_below(6)]);
                    }
                    let request = SqlToFormat {
                        text: text.clone(),
                        dialect,
                        options: SqlFormatOptions::default(),
                    };
                    if format_sql(&request).is_ok() {
                        check_promises(&format!("{dialect:?} {text:?}"), &text, dialect);
                        checked += 1;
                    }
                }
                assert!(checked > TEXTS_PER_DIALECT / 4, "{dialect:?}: {checked}");
            });
        }
    });
}

/// More were run when the formatter was written; this many take a few seconds unoptimized.
const TEXTS_PER_DIALECT: usize = 1500;

fn sql_files(folder: &Path, files: &mut Vec<PathBuf>) {
    let entries = fs::read_dir(folder).expect("the fixtures can be listed");
    for entry in entries {
        let path = entry.expect("a fixture entry").path();
        if path.is_dir() {
            sql_files(&path, files);
        } else if path.extension().is_some_and(|extension| extension == "sql") {
            files.push(path);
        }
    }
}

fn dialect_of(path: &str) -> Dialect {
    if path.contains("sqlserver") {
        Dialect::Sqlserver
    } else if path.contains("sqlite") {
        Dialect::Sqlite
    } else if path.contains("mariadb") {
        Dialect::Mariadb
    } else if path.contains("mysql") || path.contains("planetscale") {
        Dialect::Mysql
    } else {
        Dialect::Postgresql
    }
}

// AC: TL-01.4
#[test]
fn every_sql_file_of_the_importer_keeps_its_tokens_and_formats_the_same_twice() {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../apps/web/src/lib/core/ts-core/import/sql/fixtures");
    let mut files = Vec::new();
    sql_files(&folder, &mut files);
    assert_eq!(files.len(), 25, "a new file belongs in this test too");
    std::thread::scope(|scope| {
        for path in files {
            scope.spawn(move || {
                let text = text_of(&fs::read(&path).expect("a fixture can be read"));
                let name = path.display().to_string();
                let in_fixtures = name.split("import/sql/fixtures/").last().unwrap_or(&name);
                check_promises(in_fixtures, &text, dialect_of(in_fixtures));
            });
        }
    });
}

/// The shortest of a few runs, so that one pause of the machine does not decide.
fn shortest_time_to_format(text: &str) -> Duration {
    let run = || {
        let start = Instant::now();
        format(text, Dialect::Mysql, SqlFormatOptions::default());
        start.elapsed()
    };
    (0..5).map(|_| run()).min().expect("a run")
}

#[test]
fn the_time_grows_with_the_text_and_not_with_its_square() {
    let statements =
        |count: usize| "INSERT INTO t (a, b) VALUES (1, 'x'), (2, 'y');\n".repeat(count);
    let rows = |count: usize| {
        let more_rows = ", (1, CASE WHEN 2 > 1 THEN 'x' END)".repeat(count);
        format!("INSERT INTO t (a, b) VALUES (0, ''){more_rows};")
    };
    for (name, short, long) in [
        ("statements", statements(500), statements(2000)),
        ("one statement", rows(500), rows(2000)),
    ] {
        let (short_time, long_time) = (
            shortest_time_to_format(&short),
            shortest_time_to_format(&long),
        );
        // Four times the text takes about 4 times as long, and 16 with a quadratic formatter.
        assert!(
            long_time < short_time * 10,
            "{name}: {short_time:?}, then {long_time:?}"
        );
    }
}

// AC: TL-01.2
#[test]
fn postgresql_comparisons_are_spaced_between_two_values_and_json_arrows_stay() {
    let formatted = |text: &str, spaces_around_operators: bool| {
        let options = SqlFormatOptions {
            spaces_around_operators,
            ..SqlFormatOptions::default()
        };
        format(text, Dialect::Postgresql, options)
    };
    for operator in [
        "@>", "<@", "&&", "?|", "?&", "@@", "~", "~*", "!~", "!~*", "<->",
    ] {
        let (tight, spaced) = (
            format!("CALL f(a{operator}b);\n"),
            format!("CALL f(a {operator} b);\n"),
        );
        assert_eq!(formatted(&tight, true), spaced);
        assert_eq!(formatted(&spaced, true), spaced);
        assert_eq!(formatted(&spaced, false), tight);
    }
    for as_written in [
        "a->b", "a->>'b'", "a#>b", "a#>>b", "a::int", "~1", "a@>-1", "@@b",
    ] {
        let text = format!("CALL f({as_written});\n");
        assert_eq!(formatted(&text, true), text);
    }
    // MySQL's `@@` starts a variable's name.
    let variable = "SET a = @@b;\n";
    let options = SqlFormatOptions::default();
    assert_eq!(format(variable, Dialect::Mysql, options), variable);
}

fn failure_of(text: &str, dialect: Dialect) -> CoreFailure {
    format_sql(&SqlToFormat {
        text: text.to_string(),
        dialect,
        options: SqlFormatOptions::default(),
    })
    .expect_err("the text cannot be read")
}

// AC: TL-01.5
#[test]
fn what_is_not_closed_is_refused_with_the_line_and_column_it_starts_at() {
    let cases = [
        (
            Dialect::Postgresql,
            "select 1;\nselect 'one",
            2,
            8,
            "This string is not closed",
        ),
        (
            Dialect::Postgresql,
            "select 'é', $$ x",
            1,
            13,
            "This string is not closed",
        ),
        (
            Dialect::Postgresql,
            "select /* a /* b */ 1",
            1,
            8,
            "This comment is not closed",
        ),
        (
            Dialect::Postgresql,
            "select \"a",
            1,
            8,
            "This quoted name is not closed",
        ),
        (
            Dialect::Mysql,
            "select 1\n  /* two",
            2,
            3,
            "This comment is not closed",
        ),
        (
            Dialect::Mysql,
            "select `a",
            1,
            8,
            "This quoted name is not closed",
        ),
        (
            Dialect::Mysql,
            "select 'it\\'s",
            1,
            8,
            "This string is not closed",
        ),
        (
            Dialect::Mysql,
            "/*!40101 set x = 1;",
            1,
            1,
            "This comment is not closed",
        ),
        (
            Dialect::Mysql,
            "/*!999999 x",
            1,
            1,
            "This comment is not closed",
        ),
        (
            Dialect::Sqlserver,
            "select N'a",
            1,
            8,
            "This string is not closed",
        ),
        (
            Dialect::Sqlserver,
            "select [a]]",
            1,
            8,
            "This quoted name is not closed",
        ),
        (
            Dialect::Sqlite,
            "select 1 /*",
            1,
            10,
            "This comment is not closed",
        ),
    ];
    for (dialect, text, line, column, problem) in cases {
        let failure = failure_of(text, dialect);
        assert_eq!(failure.code, ErrorCode::ParseError, "{text}");
        assert_eq!(
            failure.message,
            format!("Line {line}, column {column}: {problem}")
        );
        let details = failure.details.expect("the place");
        assert_eq!(details["line"], json!(line), "{text}");
        assert_eq!(details["column"], json!(column), "{text}");
    }
}

/// Sends `sql.format` to a core with no document, and lets it work until it has answered.
fn answer_of(core: &mut Core, id: u64, payload: Value) -> Value {
    let request = json!({ "v": 1, "id": id, "type": "sql.format", "payload": payload });
    let environment = &mut FixedEnvironment::new();
    let mut messages = core.handle_message(&request, environment);
    while core.has_pending_work() {
        messages.extend(core.run_pending_work(environment));
    }
    messages
        .into_iter()
        .find(|message| message["id"] == json!(id))
        .expect("an answer")
}

// AC: TL-01.2
#[test]
fn the_request_needs_no_document_and_every_option_has_a_default() {
    let mut core = Core::new("0.0.0");
    let text = "select a from t where b=1 and c=2;";
    let answer = answer_of(&mut core, 1, json!({ "text": text, "dialect": "mysql" }));
    let formatted = "select\n  a\nfrom\n  t\nwhere\n  b = 1\n  and c = 2;\n";
    assert_eq!(answer["result"], json!({ "text": formatted }));
    let same = answer_of(
        &mut core,
        2,
        json!({ "text": text, "dialect": "mysql", "options": {} }),
    );
    assert_eq!(same["result"], answer["result"]);
}

// AC: TL-01.2
#[test]
fn a_wrong_option_dialect_or_text_is_refused() {
    let mut core = Core::new("0.0.0");
    let with_options =
        |options: Value| json!({ "text": "", "dialect": "mysql", "options": options });
    for payload in [
        json!({ "dialect": "mysql" }),
        json!({ "text": 1, "dialect": "mysql" }),
        json!({ "text": "" }),
        json!({ "text": "", "dialect": "oracle" }),
        with_options(json!([])),
        with_options(json!({ "indent": "3" })),
        with_options(json!({ "indent": 2 })),
        with_options(json!({ "width": 1001 })),
        with_options(json!({ "width": -1 })),
        with_options(json!({ "blank_lines": 6 })),
        with_options(json!({ "colour": "red" })),
    ] {
        let answer = answer_of(&mut core, 1, payload.clone());
        assert_eq!(
            answer["error"]["code"],
            json!("invalid_request"),
            "{payload}"
        );
    }
}

// AC: TL-01.5
#[test]
fn a_text_over_the_import_limit_is_refused_before_it_is_read() {
    let mut core = Core::new("0.0.0");
    // Its string is not closed either: the size is what it is refused for.
    let text = format!("'{}", "x".repeat(LARGEST_IMPORT_BYTES));
    let answer = answer_of(&mut core, 1, json!({ "text": text, "dialect": "mysql" }));
    assert_eq!(answer["error"]["code"], json!("too_large"));
    assert_eq!(
        answer["error"]["details"],
        json!({ "bytes": LARGEST_IMPORT_BYTES + 1, "limit": LARGEST_IMPORT_BYTES })
    );
}

#[test]
fn brackets_as_deep_as_the_text_is_long_are_formatted() {
    let text = "(".repeat(100_000) + &")".repeat(100_000);
    let formatted = format(&text, Dialect::Mysql, SqlFormatOptions::default());
    assert_eq!(characters(&formatted), text);
}
