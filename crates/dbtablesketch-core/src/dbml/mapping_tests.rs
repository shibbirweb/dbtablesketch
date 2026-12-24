use std::path::{Path, PathBuf};

use super::mapping::{MappedText, map_to_schema};
use super::parser::parse;
use crate::model::{
    Column, ColumnDefault, ColumnType, Dialect, IndexKind, IndexPart, SchemaSection, SortOrder,
    Table, TypeParameter,
};

/// The cases of `@dbml/core` that have an expected document too.
const DBML_CORE_FIXTURES: &[&str] = &[
    "comments-in-odd-places",
    "general-schema",
    "project-with-every-block",
];

/// Set it to `1` to write the expected documents instead of comparing with them; read each one
/// against its DBML before committing it.
const WRITE_DOCUMENTS_VARIABLE: &str = "WRITE_DBML_DOCUMENTS";

pub(super) fn schema_in(source: &str, dialect: Dialect) -> SchemaSection {
    map_to_schema(&parse(source), dialect).schema
}

pub(super) fn schema_of(source: &str) -> SchemaSection {
    schema_in(source, Dialect::Postgresql)
}

/// The only table of `source`.
fn table_of(source: &str) -> Table {
    let tables = schema_of(source).tables;
    assert_eq!(tables.len(), 1, "{source}");
    tables.into_iter().next().expect("a table")
}

/// The column that `line` makes.
fn column_in(line: &str, dialect: Dialect) -> Column {
    let schema = schema_in(&format!("Table t {{\n  {line}\n}}"), dialect);
    schema
        .tables
        .into_iter()
        .flat_map(|table| table.columns)
        .next()
        .unwrap_or_else(|| panic!("no column from {line}"))
}

fn column_of(line: &str) -> Column {
    column_in(line, Dialect::Postgresql)
}

fn named(name: &str, params: Vec<TypeParameter>, array_dims: u32) -> ColumnType {
    ColumnType::Named {
        name: name.to_owned(),
        params,
        array_dims,
        values: None,
    }
}

fn with_values(name: &str, values: &[&str], array_dims: u32) -> ColumnType {
    ColumnType::Named {
        name: name.to_owned(),
        params: Vec::new(),
        array_dims,
        values: Some(values.iter().map(|value| (*value).to_owned()).collect()),
    }
}

fn number(value: f64) -> TypeParameter {
    TypeParameter::Number(value)
}

fn word(text: &str) -> TypeParameter {
    TypeParameter::Text(text.to_owned())
}

fn text_default(value: &str) -> Option<ColumnDefault> {
    Some(ColumnDefault::String {
        value: value.to_owned(),
    })
}

pub(super) fn fixtures_folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("src/dbml/fixtures")
}

/// The name and text of every fixture that has an expected document: all that are not broken on
/// purpose.
pub(super) fn valid_fixtures() -> Vec<(String, String)> {
    let mut names: Vec<String> = std::fs::read_dir(fixtures_folder())
        .expect("the fixtures")
        .filter_map(|entry| {
            let file_name = entry.expect("a file").file_name().into_string();
            let file_name = file_name.expect("a UTF-8 name");
            file_name.strip_suffix(".dbml").map(str::to_owned)
        })
        .filter(|name| !name.starts_with("invalid-"))
        .collect();
    names.sort();
    let in_dbml_core = DBML_CORE_FIXTURES
        .iter()
        .map(|name| ((*name).to_owned(), format!("dbml-core/{name}.dbml")));
    names
        .into_iter()
        .map(|name| (name.clone(), format!("{name}.dbml")))
        .chain(in_dbml_core)
        .map(|(name, path)| {
            let source = std::fs::read_to_string(fixtures_folder().join(path));
            (name, source.expect("a fixture"))
        })
        .collect()
}

/// What an expected document holds: the schema, with the project beside it when there is one.
fn document_text(mapped: &MappedText) -> String {
    let document = match &mapped.project {
        Some(project) => serde_json::to_string_pretty(&ProjectDocument {
            project: ProjectText {
                name: project.name.as_deref(),
                note: project.note.as_deref(),
                database_type: project.database_type.as_deref(),
            },
            schema: &mapped.schema,
        }),
        None => serde_json::to_string_pretty(&mapped.schema),
    };
    format!("{}\n", document.expect("a document"))
}

#[derive(serde::Serialize)]
struct ProjectDocument<'mapped> {
    project: ProjectText<'mapped>,
    schema: &'mapped SchemaSection,
}

#[derive(serde::Serialize)]
struct ProjectText<'mapped> {
    name: Option<&'mapped str>,
    note: Option<&'mapped str>,
    database_type: Option<&'mapped str>,
}

// AC: CM-03.2
#[test]
fn every_valid_fixture_maps_to_its_document() {
    let is_writing = std::env::var(WRITE_DOCUMENTS_VARIABLE).is_ok_and(|value| value == "1");
    for (fixture_name, source) in valid_fixtures() {
        let document_path = fixtures_folder().join(format!("documents/{fixture_name}.json"));
        let document = document_text(&map_to_schema(&parse(&source), Dialect::Postgresql));
        if is_writing {
            std::fs::write(document_path, document).expect("a written document");
            continue;
        }
        let expected = std::fs::read_to_string(document_path)
            .unwrap_or_else(|_| panic!("{fixture_name} has no expected document"));
        assert_eq!(document, expected, "{fixture_name}");
    }
}

#[test]
fn every_prefix_of_every_valid_fixture_maps_without_a_panic() {
    for (_, source) in valid_fixtures() {
        let step = if source.len() > 1000 { 7 } else { 1 };
        for (prefix_end, _) in source.char_indices().step_by(step) {
            schema_of(&source[..prefix_end]);
        }
    }
}

#[test]
fn every_prefix_of_every_branch_maps_without_a_panic() {
    let source = include_str!("every-branch-schema.dbml");
    for (prefix_end, _) in source.char_indices() {
        schema_in(&source[..prefix_end], Dialect::Mysql);
    }
    let schema = schema_of(source);
    assert_eq!(schema.tables.len(), 2);
    assert_eq!(schema.enums.len(), 2);
}

#[test]
fn bare_and_quoted_types_read_alike() {
    let cases = [
        ("int", named("int", vec![], 0)),
        ("VARCHAR(45)", named("varchar", vec![number(45.0)], 0)),
        (
            "decimal(12, 2)",
            named("decimal", vec![number(12.0), number(2.0)], 0),
        ),
        (
            "\"numeric(10, -2)[]\"",
            named("numeric", vec![number(10.0), number(-2.0)], 1),
        ),
        ("numeric(10, -2)[]", {
            named("numeric", vec![number(10.0), number(-2.0)], 1)
        }),
        ("text[]", named("text", vec![], 1)),
        ("text[][3]", named("text", vec![], 2)),
        ("\"text[][]\"", named("text", vec![], 2)),
        ("\"text[3]\"[]", named("text", vec![], 2)),
        (
            "\"character varying\"(20)",
            named("character varying", vec![number(20.0)], 0),
        ),
        (
            "\"TIMESTAMP with  time zone\"",
            named("timestamp with time zone", vec![], 0),
        ),
        (
            "\"timestamp(3) with time zone\"",
            named("timestamp with time zone", vec![number(3.0)], 0),
        ),
        (
            "geometry(Point, 4326)",
            named("geometry", vec![word("Point"), number(4326.0)], 0),
        ),
        (
            "money(max(1, 2), 1e999)",
            named("money", vec![word("max(1, 2)"), word("1e999")], 0),
        ),
        ("OrderStatus", named("OrderStatus", vec![], 0)),
        ("\"Order Status\"", named("Order Status", vec![], 0)),
        ("shop.OrderStatus", named("shop.OrderStatus", vec![], 0)),
        // A name with quotes of its own, as PostgreSQL needs it, stays whole.
        (r#""\"Name\"""#, named("\"Name\"", vec![], 0)),
        (r#""sales.\"Name\"[]""#, named("sales.\"Name\"", vec![], 1)),
        (
            r#""\"size  (old)\"(3)[]""#,
            named("\"size  (old)\"", vec![number(3.0)], 1),
        ),
        ("decimal()", named("decimal", vec![], 0)),
        ("decimal(12 /* digits */, 2)", {
            named("decimal", vec![number(12.0), number(2.0)], 0)
        }),
    ];
    for (type_text, column_type) in cases {
        let column = column_of(&format!("a {type_text} [unique]"));
        assert_eq!(column.column_type, column_type, "{type_text}");
        assert!(column.unique, "{type_text}");
    }
}

// AC: DB-15.2
#[test]
fn max_is_read_in_lower_case_where_the_type_takes_it() {
    for type_text in ["nvarchar(MAX)", "NVARCHAR(Max)", "\"nvarchar(MAX)\""] {
        let column = column_in(&format!("a {type_text}"), Dialect::Sqlserver);
        let expected = named("nvarchar", vec![word("max")], 0);
        assert_eq!(column.column_type, expected, "{type_text}");
    }
    // `nchar` takes no word, and neither does PostgreSQL's `varchar`.
    let column = column_in("a nchar(MAX)", Dialect::Sqlserver);
    assert_eq!(column.column_type, named("nchar", vec![word("MAX")], 0));
    let column = column_in("a varchar(MAX)", Dialect::Postgresql);
    assert_eq!(column.column_type, named("varchar", vec![word("MAX")], 0));
}

#[test]
fn enum_and_set_keep_their_values() {
    let cases = [
        ("enum('s', 'it''s')", with_values("enum", &["s", "it's"], 0)),
        (
            "\"enum('s', 'it''s')[]\"",
            with_values("enum", &["s", "it's"], 1),
        ),
        (
            r"SET('it\'s', 'a, (b)')",
            with_values("set", &["it's", "a, (b)"], 0),
        ),
        (
            "enum('', \"x\", y)",
            with_values("enum", &["", "x", "y"], 0),
        ),
        // In a quoted type the backslash is read once, by the quoted name.
        (r#""enum('a\\b')""#, with_values("enum", &[r"a\b"], 0)),
    ];
    for (type_text, column_type) in cases {
        let column = column_in(&format!("a {type_text}"), Dialect::Mysql);
        assert_eq!(column.column_type, column_type, "{type_text}");
    }
}

#[test]
fn unsigned_is_a_setting_where_the_dialect_has_it() {
    let bigint = named("bigint", vec![], 0);
    for dialect in [Dialect::Mysql, Dialect::Mariadb] {
        let column = column_in("a \"BIGINT UNSIGNED\"", dialect);
        assert_eq!(
            (column.column_type, column.unsigned),
            (bigint.clone(), true)
        );
        let column = column_in("a \"decimal(10, 2) unsigned\"", dialect);
        let decimal = named("decimal", vec![number(10.0), number(2.0)], 0);
        assert_eq!((column.column_type, column.unsigned), (decimal, true));
        let column = column_in("a \"text unsigned\"", dialect);
        let custom = named("text unsigned", vec![], 0);
        assert_eq!((column.column_type, column.unsigned), (custom, false));
    }
    let column = column_of("a \"BIGINT UNSIGNED\"");
    let custom = named("BIGINT UNSIGNED", vec![], 0);
    assert_eq!((column.column_type, column.unsigned), (custom, false));
}

/// An enum's name and that of its schema.
type EnumNames = (String, Option<String>);

/// The enum a column's type is, or `None` when it is another type.
fn enum_of_column(schema: &SchemaSection, column: &Column) -> Option<EnumNames> {
    let ColumnType::NamedEnum { enum_id, .. } = &column.column_type else {
        return None;
    };
    let named_enum = schema
        .enums
        .iter()
        .find(|named_enum| named_enum.id == *enum_id)
        .expect("an enum of the schema");
    let schema_name = schema
        .schemas
        .iter()
        .find(|namespace| Some(&namespace.id) == named_enum.schema_id.as_ref())
        .map(|namespace| namespace.name.clone());
    Some((named_enum.name.clone(), schema_name))
}

#[test]
fn an_enum_is_found_by_its_schema_the_tables_own_or_anywhere() {
    let source = "
Table sales.orders {
  dotted stock.state
  own state
  own_array state[]
  elsewhere level
  several kind
  catalog_name text
  with_params state(3)
  default_schema public.state
  missing_there stock.level
  quoted \"size (old)\"
  three_parts shop.stock.state
}

Enum state { a }
Enum stock.state { b }
Enum sales.state { c }
Enum log.level { d }
Enum stock.kind { e }
Enum log.kind { f }
Enum public.text { g }
Enum \"size (old)\" { h }
";
    let schema = schema_of(source);
    let table = &schema.tables[0];
    let found: Vec<(&str, Option<EnumNames>)> = table
        .columns
        .iter()
        .map(|column| (column.name.as_str(), enum_of_column(&schema, column)))
        .collect();
    let in_schema =
        |name: &str, schema_name: &str| Some((name.to_owned(), Some(schema_name.to_owned())));
    let in_own_schema = |name: &str| Some((name.to_owned(), None));
    assert_eq!(
        found,
        [
            ("dotted", in_schema("state", "stock")),
            ("own", in_schema("state", "sales")),
            ("own_array", in_schema("state", "sales")),
            ("elsewhere", in_schema("level", "log")),
            ("several", None),
            ("catalog_name", in_own_schema("text")),
            ("with_params", None),
            ("default_schema", in_own_schema("state")),
            ("missing_there", None),
            ("quoted", in_own_schema("size (old)")),
            ("three_parts", in_schema("state", "stock")),
        ]
    );
    let array_dims = match &table.columns[2].column_type {
        ColumnType::NamedEnum { array_dims, .. } => *array_dims,
        ColumnType::Named { .. } => 0,
    };
    assert_eq!(array_dims, 1);
    // `public` is the diagram's own schema, and the others come in the order they are named.
    let schema_names: Vec<&str> = schema
        .schemas
        .iter()
        .map(|namespace| namespace.name.as_str())
        .collect();
    assert_eq!(schema_names, ["sales", "stock", "log"]);
}

#[test]
fn a_bare_enum_in_a_schemas_table_can_be_the_diagrams_own() {
    let schema = schema_of("Table a.t { s state }\nEnum state { x }\nEnum b.state { y }");
    assert_eq!(
        enum_of_column(&schema, &schema.tables[0].columns[0]),
        Some(("state".to_owned(), None))
    );
}

#[test]
fn a_table_keeps_what_its_header_and_notes_say() {
    let table = table_of(
        "Table shop.public.\"order lines\" as \"o l\" [headercolor: #abc, headercolor: #AABBCC, \
         note: 'header'] {\n  id int\n  Note: 'first'\n  Note {\n    'last'\n  }\n}",
    );
    assert_eq!(table.name, "order lines");
    assert_eq!(table.schema_id, None);
    assert_eq!(table.alias.as_deref(), Some("o l"));
    assert_eq!(table.color.as_deref(), Some("#AABBCC"));
    assert_eq!(table.comment, "last");
    // The file format has no colors of four digits.
    assert_eq!(
        table_of("Table t [headercolor: #abcd] { id int }").color,
        None
    );
}

#[test]
fn ids_count_up_in_the_order_things_are_made() {
    let schema =
        schema_of("Table s.t {\n  id int [check: `id > 0`]\n  indexes { id }\n}\nEnum e { a }");
    let table = &schema.tables[0];
    let ids = [
        &schema.schemas[0].id,
        &table.id,
        &schema.enums[0].id,
        &table.columns[0].id,
        &table.columns[0].checks[0].id,
        &table.indexes[0].id,
    ];
    assert_eq!(
        ids,
        ["dbml-1", "dbml-2", "dbml-3", "dbml-4", "dbml-5", "dbml-6"]
    );
}

#[test]
fn a_default_keeps_its_kind() {
    let cases = [
        ("'a'", text_default("a")),
        ("\"a\"", text_default("a")),
        ("'''\n  a\n  '''", text_default("a")),
        ("'true'", text_default("true")),
        ("Status.active", text_default("active")),
        ("shop.Status.\"on hold\"", text_default("on hold")),
        ("active", text_default("active")),
        ("TRUE", Some(ColumnDefault::Boolean { value: true })),
        ("False", Some(ColumnDefault::Boolean { value: false })),
        ("NULL", Some(ColumnDefault::Null)),
        ("+-2", Some(ColumnDefault::Number { value: -2.0 })),
        ("1e999", None),
        (
            r"`concat(\`a\`, '\n')`",
            Some(ColumnDefault::Expression {
                value: r"concat(`a`, '\n')".to_owned(),
            }),
        ),
    ];
    for (written, default) in cases {
        let column = column_of(&format!("a int [default: {written}]"));
        assert_eq!(column.default, default, "{written}");
    }
}

#[test]
fn settings_of_a_column_count_as_the_last_one_says() {
    let column = column_of(
        "a int [NOT  NULL, null, default: 1, default: 2, note: 'x', note: 'y', check: `a > 0`, \
         check: `a < 9`, Increment]",
    );
    assert!(!column.nullable);
    assert!(column.auto_increment);
    assert_eq!(column.default, Some(ColumnDefault::Number { value: 2.0 }));
    assert_eq!(column.comment, "y");
    let expressions: Vec<&str> = column
        .checks
        .iter()
        .map(|check| check.expression.as_str())
        .collect();
    assert_eq!(expressions, ["a > 0", "a < 9"]);
    let column = column_of("a int [primary key, null]");
    assert!(column.primary_key && !column.nullable);
    assert!(column_of("a int").nullable);
}

#[test]
fn an_index_keeps_the_parts_the_table_has() {
    let table = table_of(
        "Table t {
  a int
  b int [null]
  indexes {
    (a [desc, asc], gone, `lower(b)` [desc]) [name: 'mixed', type: BTREE]
    b [unique, pk, note: 'key']
    gone
    (gone, other) [unique]
  }
}",
    );
    let [mixed, key] = table.indexes.as_slice() else {
        panic!("two indexes, not {:?}", table.indexes);
    };
    assert_eq!(mixed.name.as_deref(), Some("mixed"));
    assert_eq!(mixed.method.as_deref(), Some("btree"));
    assert_eq!(mixed.kind, IndexKind::Index);
    assert_eq!(
        mixed.parts,
        [
            IndexPart::Column {
                column_id: table.columns[0].id.clone(),
                order: SortOrder::Asc,
                length: None,
            },
            IndexPart::Expression {
                expression: "lower(b)".to_owned(),
                order: SortOrder::Desc,
            },
        ]
    );
    assert_eq!(key.kind, IndexKind::Primary);
    assert_eq!(key.comment, "key");
    // The key's column is not null, but its own settings say nothing of a key (D16).
    let column = &table.columns[1];
    assert!(!column.nullable && !column.primary_key && !column.unique);
    assert!(table.columns[0].nullable);
}

#[test]
fn broken_and_empty_parts_are_left_out() {
    let schema = schema_of(
        "Table {\n  id int\n}\nTable \"\" { id int }\nEnum { a }\nTable t {\n  no_type\n  \"\" int\n  \
         empty_type \"\"\n  id int [default: , note: , check: ``]\n  checks {\n    ``\n  }\n}\n\
         Enum e {\n  \"\"\n  a\n}",
    );
    assert_eq!(schema.tables.len(), 1);
    let table = &schema.tables[0];
    assert_eq!(table.columns.len(), 1);
    assert_eq!(table.columns[0].name, "id");
    assert_eq!(table.columns[0].default, None);
    assert!(table.columns[0].checks.is_empty() && table.checks.is_empty());
    assert_eq!(schema.enums.len(), 1);
    assert_eq!(schema.enums[0].values.len(), 1);
}
