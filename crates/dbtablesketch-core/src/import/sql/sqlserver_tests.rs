//! SQL Server's own ways of writing (DB-15.4 to DB-15.6), the same cases as
//! `sqlserver-scripts.test.ts`; the whole scripts are checked against the shared fixtures in
//! `tests/sql_import_payloads.rs`.

use super::*;
use crate::core::CoreEnvironment;
use crate::import::{ImportInput, ImportStep, ParsedImport, text_of};
use crate::jobs::WorkSlice;
use crate::model::{Column, ColumnDefault, ColumnType, Identity, Table, TypeParameter};

struct StoppedClock;

impl CoreEnvironment for StoppedClock {
    fn now_milliseconds(&mut self) -> u64 {
        0
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn import_text(text: &str, chosen: Option<Dialect>) -> ParsedImport {
    let mut parse = SqlImporter
        .start(ImportInput {
            text: text.to_string(),
            bytes: Vec::new(),
            dialect: chosen,
            diagram_dialect: None,
            failed_statements: Vec::new(),
        })
        .expect("this build reads the format");
    loop {
        match parse.advance(&mut WorkSlice::new(&mut StoppedClock)) {
            Ok(ImportStep::Finished(parsed)) => return *parsed,
            Ok(ImportStep::Working { .. }) => {}
            Err(failure) => panic!("the import fails: {failure:?}"),
        }
    }
}

fn import_small(text: &str) -> ParsedImport {
    import_text(text, Some(Dialect::Sqlserver))
}

fn lines_of(text: &str) -> Vec<u64> {
    split_statements(text, SqlFlavor::SqlServer)
        .iter()
        .map(|statement| statement.first_line)
        .collect()
}

fn only_table(parsed: &ParsedImport) -> &Table {
    assert_eq!(parsed.schema.tables.len(), 1);
    &parsed.schema.tables[0]
}

fn type_text(column: &Column) -> String {
    match &column.column_type {
        ColumnType::Named { name, params, .. } => {
            let params: Vec<String> = params
                .iter()
                .map(|param| match param {
                    TypeParameter::Number(number) => number.to_string(),
                    TypeParameter::Text(text) => text.clone(),
                })
                .collect();
            format!("{name}({})", params.join(","))
        }
        ColumnType::NamedEnum { .. } => String::from("an enum"),
    }
}

fn warnings_of(parsed: &ParsedImport) -> Vec<(u64, &str)> {
    parsed
        .warnings
        .iter()
        .map(|warning| (warning.line.unwrap_or(0), warning.message.as_str()))
        .collect()
}

fn skipped_lines(parsed: &ParsedImport) -> Vec<u64> {
    parsed
        .skipped
        .iter()
        .filter_map(|skipped| skipped.line)
        .collect()
}

// AC: DB-15.4
#[test]
fn a_go_line_ends_a_statement_in_any_case_with_a_count_or_a_comment() {
    assert_eq!(
        lines_of("SELECT 1\nGO\nSELECT 2\n  go 5\nSELECT 3\r\nGo -- done\r\nSELECT 4"),
        [1, 3, 5, 7]
    );
    for text in [
        "SELECT 1 AS\ngo, 2\nFROM a",
        "SELECT 'a\nGO\nb'",
        "SELECT 1 /* a /* b */\nGO\n*/ + 1",
        "SELECT 1 +\nGOAL",
    ] {
        assert_eq!(lines_of(text), [1], "{text}");
    }
}

// AC: DB-15.4
#[test]
fn a_statement_without_a_semicolon_ends_before_the_line_that_starts_the_next() {
    assert_eq!(
        lines_of(
            "CREATE TABLE a (\nid int\n)\nCREATE INDEX i ON a (id)\nSET NOCOUNT ON\nDROP TABLE b"
        ),
        [1, 4, 5, 6]
    );
    assert_eq!(
        lines_of("ALTER TABLE a\nALTER COLUMN b int\nALTER TABLE a\nDROP CONSTRAINT c"),
        [1, 3]
    );
    assert_eq!(
        lines_of("ALTER TABLE a ADD FOREIGN KEY (b) REFERENCES c (d) ON DELETE\nSET NULL"),
        [1]
    );
}

// AC: DB-15.4
#[test]
fn a_procedure_function_trigger_or_view_runs_to_its_go() {
    for start in [
        "CREATE PROCEDURE a AS",
        "create or alter proc a as",
        "ALTER FUNCTION a() RETURNS int AS",
        "CREATE TRIGGER a ON b AFTER INSERT AS",
        "CREATE VIEW a AS",
    ] {
        let text = format!("{start}\nSELECT 1;\nCREATE TABLE #b (id int);\nGO\nSELECT 2");
        assert_eq!(lines_of(&text), [1, 5], "{start}");
    }
}

// AC: DB-15.4
#[test]
fn a_table_made_only_when_it_is_missing_is_read() {
    let parsed = import_small(
        "IF OBJECT_ID('dbo.a') IS NOT NULL DROP TABLE dbo.a;
IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_b')
ALTER TABLE [dbo].[b] DROP CONSTRAINT [FK_b]
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE name = 'a')
BEGIN
CREATE TABLE [dbo].[a](
  [id] [int] NOT NULL,
  [size] [int] NULL
)
END
GO
IF COL_LENGTH('a', 'note') IS NULL ALTER TABLE a ADD note nvarchar(20) NULL
IF NOT EXISTS (SELECT * FROM sys.indexes) CREATE INDEX [by size] ON a (size)
ELSE
PRINT 'nothing to do'",
    );
    let table = only_table(&parsed);
    assert_eq!((table.columns.len(), table.indexes.len()), (3, 1));
    assert_eq!(warnings_of(&parsed), []);
    assert!(parsed.skipped.is_empty(), "{:?}", parsed.skipped);
}

// AC: DB-15.4
#[test]
fn settings_pass_without_a_line_and_what_is_left_out_has_one() {
    let parsed = import_small(
        ":setvar DatabaseName \"Shop\"
:on error exit
USE [$(DatabaseName)]
GO
SET ANSI_NULLS ON
PRINT N'Creating'
DECLARE @n int
GRANT SELECT ON a TO b
DENY INSERT ON a TO b
ALTER AUTHORIZATION ON a TO b
ALTER DATABASE [Shop] SET RECOVERY SIMPLE
RAISERROR ('stop', 16, 1)
CREATE TABLE #temporary (id int)
INSERT INTO a VALUES (1)
BULK INSERT a FROM 'a.csv'
EXEC sp_rename 'a', 'b'",
    );
    assert_eq!(warnings_of(&parsed), []);
    assert_eq!(skipped_lines(&parsed), [13, 14, 15, 16]);
}

// AC: DB-15.4
#[test]
fn a_type_may_have_two_names_several_words_and_max_in_any_letter_case() {
    let parsed = import_small(
        "CREATE TABLE a (
  a [sys].[geography], b [dbo].[int], c NVARCHAR(MAX), d \"varbinary\"([max]),
  e national character varying (20), f national char(3), g character varying(4), h double precision,
  i binary varying(9), j [other].[Kind](3), k xml(CONTENT dbo.Notes), l sysname
)",
    );
    let columns = &only_table(&parsed).columns;
    let types: Vec<String> = columns.iter().map(type_text).collect();
    assert_eq!(
        types,
        [
            "geography()",
            "int()",
            "nvarchar(max)",
            "varbinary(max)",
            "nvarchar(20)",
            "nchar(3)",
            "varchar(4)",
            "double precision()",
            "varbinary(9)",
            "other.Kind(3)",
            "xml()",
            "nvarchar(128)",
        ]
    );
    assert!(!columns[11].nullable);
    assert_eq!(
        warnings_of(&parsed),
        [(
            4,
            "Column a.k: the XML schema CONTENT dbo.Notes is not kept"
        )]
    );
}

// AC: DB-15.4
#[test]
fn identities_keep_their_seed_and_options_of_storage_are_read_past() {
    let parsed = import_small(
        "CREATE TABLE a (
  id bigint IDENTITY NOT FOR REPLICATION CONSTRAINT pk PRIMARY KEY NONCLUSTERED WITH (FILLFACTOR = 80) ON [PRIMARY],
  down int identity(-1, -2),
  code int UNIQUE CLUSTERED WITH FILLFACTOR = 80,
  secret nvarchar(9) COLLATE Latin1_General_BIN2 MASKED WITH (FUNCTION = 'default()') NULL,
  other int CONSTRAINT fk FOREIGN KEY REFERENCES a (id) ON DELETE SET NULL NOT FOR REPLICATION,
  size int CONSTRAINT df DEFAULT 1 WITH VALUES CONSTRAINT ck CHECK NOT FOR REPLICATION (size > 0),
  number int DEFAULT NEXT VALUE FOR dbo.numbers NOT NULL
)",
    );
    let columns = &only_table(&parsed).columns;
    let identity = |seed, increment| Some(Identity { seed, increment });
    assert_eq!(columns[0].identity, identity(1.0, 1.0));
    assert_eq!(columns[1].identity, identity(-1.0, -2.0));
    assert!(columns[0].primary_key && columns[0].auto_increment && columns[2].unique);
    assert_eq!(
        columns[5].default,
        Some(ColumnDefault::Number { value: 1.0 })
    );
    assert_eq!(columns[5].checks[0].name.as_deref(), Some("ck"));
    assert_eq!(
        columns[6].default,
        Some(ColumnDefault::Expression {
            value: "NEXT VALUE FOR dbo.numbers".to_string()
        })
    );
    let relationship = &parsed.schema.relationships[0];
    assert_eq!(relationship.name.as_deref(), Some("fk"));
    assert_eq!(warnings_of(&parsed), []);
}

// AC: DB-15.4
#[test]
fn a_computed_column_takes_the_type_its_expression_names() {
    let parsed = import_small(
        "CREATE TABLE a (
  b AS CAST(c AS decimal(9, 2)) PERSISTED NOT NULL,
  d AS (CONVERT([bit], c)),
  e AS CONVERT(int, c) + 1,
  f AS (CASE WHEN c IS NOT NULL THEN 1 ELSE 0 END) PERSISTED UNIQUE,
  c int
)",
    );
    let columns = &only_table(&parsed).columns;
    let types: Vec<(String, bool, bool)> = columns
        .iter()
        .map(|column| (type_text(column), column.nullable, column.unique))
        .collect();
    assert_eq!(
        types,
        [
            ("decimal(9,2)".to_string(), false, false),
            ("bit()".to_string(), true, false),
            ("sql_variant()".to_string(), true, false),
            ("sql_variant()".to_string(), true, true),
            ("int()".to_string(), true, false),
        ]
    );
    assert_eq!(parsed.warnings.len(), 4);
}

// AC: DB-15.4
#[test]
fn one_add_of_alter_table_brings_columns_keys_defaults_and_checks() {
    let parsed = import_small(
        "CREATE TABLE a (id int NOT NULL, size int)
ALTER TABLE a WITH NOCHECK ADD
  CONSTRAINT pk PRIMARY KEY (id), CONSTRAINT ck CHECK (size > 0),
  note nvarchar(9) NOT NULL, DEFAULT N'x' FOR note, UNIQUE NONCLUSTERED (size, note),
  CONSTRAINT fk FOREIGN KEY (size) REFERENCES a
ALTER TABLE a CHECK CONSTRAINT ALL
ALTER TABLE a ADD DEFAULT 1 FOR missing",
    );
    let table = only_table(&parsed);
    assert!(table.columns[0].primary_key);
    assert_eq!(
        table.columns[2].default,
        Some(ColumnDefault::String {
            value: "x".to_string()
        })
    );
    assert_eq!((table.checks.len(), table.indexes.len()), (1, 1));
    assert_eq!(parsed.schema.relationships.len(), 1);
    assert_eq!(
        warnings_of(&parsed),
        [(
            7,
            "Default on a names column missing, which does not exist; it was not imported"
        )]
    );
}

// AC: DB-15.4
#[test]
fn indexes_of_every_spelling_are_read_in_the_table_too() {
    let parsed = import_small(
        "CREATE TABLE a (
  b int, c int, place geometry,
  INDEX i1 (b DESC), INDEX i2 UNIQUE NONCLUSTERED (b, c) WHERE c > 0 WITH (FILLFACTOR = 80)
)
CREATE UNIQUE CLUSTERED INDEX i3 ON a (c, b) WITH (DROP_EXISTING = OFF) ON [PRIMARY]
CREATE NONCLUSTERED INDEX i4 ON a (c) INCLUDE (b) WHERE (b > 0) ON [PRIMARY]
CREATE SPATIAL INDEX i5 ON a (place) USING GEOMETRY_GRID WITH (BOUNDING_BOX = (0, 0, 9, 9))
CREATE CLUSTERED COLUMNSTORE INDEX i6 ON a",
    );
    let indexes: Vec<(Option<&str>, Option<&str>)> = only_table(&parsed)
        .indexes
        .iter()
        .map(|index| (index.name.as_deref(), index.method.as_deref()))
        .collect();
    assert_eq!(
        indexes,
        [
            (Some("i1"), None),
            (Some("i2"), None),
            (Some("i3"), None),
            (Some("i4"), None),
            (Some("i5"), Some("spatial")),
        ]
    );
    assert_eq!(
        warnings_of(&parsed),
        [
            (
                3,
                "Index i2 is unique only for rows where c > 0; it was imported as a plain index"
            ),
            (6, "Index i4: INCLUDE (b) is not kept"),
            (
                6,
                "Index i4 only covers rows where (b > 0); it was imported for every row"
            ),
        ]
    );
    assert_eq!(skipped_lines(&parsed), [8]);
}

// AC: DB-15.4
#[test]
fn comments_are_read_by_position_and_by_name() {
    let parsed = import_small(
        "CREATE SCHEMA s
GO
CREATE TABLE s.a (b int, c int)
EXECUTE sp_addextendedproperty 'MS_Description', 'By position', 'user', s, 'table', a, NULL, NULL
EXEC [Shop].[sys].[sp_addextendedproperty] @level0name = [s], @level0type = N'SCHEMA', @value = N'By name', @name = N'MS_Description', @level1type = N'TABLE', @level1name = [a], @level2type = N'COLUMN', @level2name = N'b'
EXEC sys.sp_addextendedproperty N'MS_Description', N'The schema', N'SCHEMA', N's'
EXEC sys.sp_addextendedproperty N'MS_Description', N'The database'
EXEC sys.sp_addextendedproperty N'MS_Description', N'An index', N'SCHEMA', N's', N'TABLE', N'a', N'INDEX', N'i'
EXEC sys.sp_addextendedproperty N'Version', N'2', N'SCHEMA', N's', N'TABLE', N'a'
EXEC sys.sp_addextendedproperty N'MS_Description', @comment, N'SCHEMA', N's', N'TABLE', N'a'
EXEC sys.sp_addextendedproperty N'MS_Description', N'No column', N'SCHEMA', N's', N'TABLE', N'a', N'COLUMN', N'z'
EXEC sys.sp_addextendedproperty N'MS_Description', N'No table', N'SCHEMA', N's', N'TABLE', N'z'",
    );
    let table = only_table(&parsed);
    assert_eq!(parsed.schema.schemas[0].comment, "The schema");
    assert_eq!(table.comment, "By position");
    assert_eq!(table.columns[0].comment, "By name");
    assert_eq!(skipped_lines(&parsed), [10]);
    assert_eq!(
        warnings_of(&parsed),
        [
            (
                11,
                "sp_addextendedproperty names column a.z, which does not exist"
            ),
            (
                12,
                "sp_addextendedproperty refers to table s.z, which is not defined; it was not imported"
            ),
        ]
    );
}

// AC: DB-15.4
#[test]
fn a_script_saved_as_utf_16_is_read_as_the_same_text() {
    let text = "CREATE TABLE [a] ([naïve 📦] [int])\r\nGO\r\n";
    let with_mark = format!("\u{feff}{text}");
    let bytes_of = |to_bytes: fn(u16) -> [u8; 2]| -> Vec<u8> {
        with_mark.encode_utf16().flat_map(to_bytes).collect()
    };
    let little_endian = bytes_of(u16::to_le_bytes);
    assert_eq!(text_of(&little_endian), text);
    assert_eq!(text_of(&bytes_of(u16::to_be_bytes)), text);
    // Half a character at the end is replaced, as `TextDecoder` does.
    let cut = &little_endian[..little_endian.len() - 1];
    assert_eq!(text_of(cut), format!("{}\u{fffd}", &text[..text.len() - 1]));
    assert_eq!(text_of(with_mark.as_bytes()), text);
}

// AC: DB-15.6
#[test]
fn each_sign_of_sql_server_is_detected_beside_a_type_mysql_has_too() {
    for text in [
        "CREATE TABLE a (name NVARCHAR(50));",
        "CREATE TABLE a (id int IDENTITY(1,1));",
        "CREATE TABLE a (id int identity (1, 1));",
        "CREATE TABLE [a] (id int);",
        "ALTER TABLE dbo.[a] ADD size int;",
        "CREATE TABLE a (id int)\nGO",
        "CREATE TABLE a (id int)\r\n  go 2 -- twice\r\nSELECT 1",
        "CREATE TABLE a (id UNIQUEIDENTIFIER);",
        "CREATE TABLE a (at DATETIME2);",
        "CREATE TABLE a (id int PRIMARY KEY NONCLUSTERED);",
        "SET ANSI_NULLS ON",
        "EXEC sp_addextendedproperty N'MS_Description', N'A', N'SCHEMA', N'dbo';",
        "CREATE TABLE [a] ([id] [int] IDENTITY(1,1))\nGO\nINSERT [a] VALUES (N'PRAGMA foreign_keys')",
    ] {
        assert_eq!(detect_sql_dialect(text), Some(Dialect::Sqlserver), "{text}");
        let mixed = format!("CREATE TABLE b (at DATETIME, size TINYINT);\n{text}");
        assert_eq!(
            detect_sql_dialect(&mixed),
            Some(Dialect::Sqlserver),
            "{mixed}"
        );
    }
}

// AC: DB-15.6
#[test]
fn sql_of_another_dialect_that_holds_a_sign_of_sql_server_keeps_its_dialect() {
    for (text, dialect) in [
        (
            "CREATE TABLE `a` (name NVARCHAR(50));",
            Some(Dialect::Mysql),
        ),
        (
            "CREATE TABLE a (name NVARCHAR(50)) ENGINE=InnoDB;",
            Some(Dialect::Mysql),
        ),
        (
            "CREATE TABLE a (id INT AUTO_INCREMENT, name NVARCHAR(50));",
            Some(Dialect::Mysql),
        ),
        (
            "CREATE TABLE [a] ([id] INTEGER PRIMARY KEY AUTOINCREMENT, [n] NVARCHAR(9));",
            Some(Dialect::Sqlite),
        ),
        (
            "ALTER TABLE a ALTER id ADD GENERATED ALWAYS AS IDENTITY (START WITH 1);",
            Some(Dialect::Postgresql),
        ),
        (
            "CREATE TABLE a (tags text[] DEFAULT ARRAY[1]::text[], more jsonb);",
            Some(Dialect::Postgresql),
        ),
        (
            "-- PostgreSQL database dump\nCOPY a FROM stdin;\ngo\n\\.",
            Some(Dialect::Postgresql),
        ),
        ("CREATE TABLE a (nvarchars int);", None),
        ("CREATE TABLE a (identity int);", None),
        ("CREATE TABLE a (go int);", None),
        ("GOTO a", None),
        ("SELECT '$.a[0]';", None),
        ("CREATE TABLE a (datetime22 int);", None),
    ] {
        assert_eq!(detect_sql_dialect(text), dialect, "{text}");
    }
}

// AC: DB-15.7
#[test]
fn a_unique_index_that_only_leaves_out_its_own_nulls_is_a_unique_key() {
    let parsed = import_small(
        "CREATE TABLE [t] ([a] int NULL, [b] int NULL, [c] int NOT NULL);
GO
CREATE UNIQUE INDEX [one] ON [t] ([a]) WHERE ([a] IS NOT NULL);
CREATE UNIQUE INDEX [both] ON [t] ([a], [b]) WHERE [a] IS NOT NULL AND [b] IS NOT NULL;
CREATE UNIQUE INDEX [required] ON [t] ([a], [c]) WHERE [a] IS NOT NULL WITH (FILLFACTOR = 80);
CREATE UNIQUE INDEX [one of two] ON [t] ([b], [a]) WHERE [a] IS NOT NULL;
CREATE UNIQUE INDEX [another column] ON [t] ([c], [a]) WHERE [a] IS NOT NULL AND [b] IS NOT NULL;
CREATE UNIQUE INDEX [a value] ON [t] ([c], [b]) WHERE [b] IS NOT NULL AND [c] > 0;
",
    );
    let table = only_table(&parsed);
    let unique: Vec<bool> = table.columns.iter().map(|column| column.unique).collect();
    assert_eq!(unique, [true, false, false]);
    let indexes: Vec<(&str, bool)> = table
        .indexes
        .iter()
        .map(|index| {
            let name = index.name.as_deref().unwrap_or_default();
            (name, index.kind == crate::model::IndexKind::Unique)
        })
        .collect();
    assert_eq!(
        indexes,
        [
            ("both", true),
            ("required", true),
            ("one of two", false),
            ("another column", false),
            ("a value", false),
        ]
    );
    let warned_lines: Vec<u64> = warnings_of(&parsed).iter().map(|(line, _)| *line).collect();
    assert_eq!(warned_lines, [6, 7, 8]);
}
