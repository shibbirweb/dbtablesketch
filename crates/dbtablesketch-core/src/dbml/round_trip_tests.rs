//! A schema written as DBML and read again is the same schema (CM-03.3).

use std::collections::{HashMap, HashSet};

use serde_json::Value;

use super::diagnostics::{Severity, diagnose};
use super::mapping::map_to_schema;
use super::mapping_tests::fixtures_folder;
use super::parser::parse;
use super::syntax_view::{RelationshipSyntax, blocks_at_the_top};
use super::write_dbml::{DbmlWriter, fits_in_column};
use super::write_dbml_as;
use crate::model::{
    Check, CodeRelationships, Column, ColumnDefault, ColumnType, Dialect, Enum, EnumValue,
    FontSize, Group, Id, Index, IndexKind, IndexPart, Note, RecordValue, Records,
    ReferentialAction, Relationship, RelationshipEnd, RelationshipKind, Schema, SchemaSection,
    SortOrder, Table, TypeParameter,
};

/// An empty text is written as none.
fn clear_empty_text(text: &mut Option<String>) {
    text.take_if(|text| text.is_empty());
}

/// An odd number of backslashes before a backtick or the end would escape it, so a space follows
/// them.
fn put_space_after_backslashes(expression: &mut String) {
    let parts: Vec<String> = expression
        .split('`')
        .map(|part| {
            let backslash_count = part.len() - part.trim_end_matches('\\').len();
            format!("{part}{}", " ".repeat(backslash_count % 2))
        })
        .collect();
    *expression = parts.join("`");
}

/// The schema that the writer's text of `schema` can stand for: what DBML cannot say is taken out.
pub(crate) fn as_dbml_can_say(mut schema: SchemaSection) -> SchemaSection {
    keep_named_schemas(&mut schema);
    let known_enum_ids: HashSet<Id> = schema.enums.iter().map(|found| found.id.clone()).collect();
    for table in &mut schema.tables {
        clear_empty_text(&mut table.alias);
        clear_empty_text(&mut table.color);
        let mut checks: Vec<Check> = Vec::new();
        for column in &mut table.columns {
            keep_column_words(column, &known_enum_ids);
            // A check in a column's settings has no name, so one with a name moves to the table.
            let (named, unnamed) = std::mem::take(&mut column.checks)
                .into_iter()
                .partition(|check| check.name.is_some());
            column.checks = unnamed;
            checks.extend::<Vec<Check>>(named);
        }
        checks.append(&mut table.checks);
        checks.iter_mut().for_each(keep_check_words);
        table.checks = checks;
        keep_index_words(table);
        keep_known_records(table);
    }
    keep_known_relationships(&mut schema);
    for group in &mut schema.groups {
        clear_empty_text(&mut group.color);
    }
    for (position, note) in schema.notes.iter_mut().enumerate() {
        // DBML's sticky notes need a name, so the writer gives them one.
        clear_empty_text(&mut note.name);
        note.name
            .get_or_insert_with(|| format!("note_{}", position + 1));
        // DBML has no words for our color names, a text size or the group of a note.
        note.color = "yellow".to_owned();
        note.font_size = FontSize::M;
        note.group_id = None;
    }
    schema
}

/// Keeps what DBML says of schemas: their names, where a table or an enum has one.
fn keep_named_schemas(schema: &mut SchemaSection) {
    let mut unused = std::mem::take(&mut schema.schemas);
    // `public` is the diagram's own schema (D15 of the dbml-parser plan).
    unused.retain(|namespace| namespace.name != "public");
    let enum_schema_ids = schema.enums.iter_mut().map(|found| &mut found.schema_id);
    let table_schema_ids = schema.tables.iter_mut().map(|table| &mut table.schema_id);
    // The reader makes a schema when it is named for the first time.
    for schema_id in enum_schema_ids.chain(table_schema_ids) {
        let is_wanted = |namespace: &Schema| Some(&namespace.id) == schema_id.as_ref();
        if let Some(place) = unused.iter().position(is_wanted) {
            // A schema's comment has no place in DBML.
            schema.schemas.push(Schema {
                comment: String::new(),
                ..unused.remove(place)
            });
        } else if !schema.schemas.iter().any(is_wanted) {
            *schema_id = None;
        }
    }
}

fn keep_check_words(check: &mut Check) {
    clear_empty_text(&mut check.name);
    put_space_after_backslashes(&mut check.expression);
}

fn keep_column_words(column: &mut Column, known_enum_ids: &HashSet<Id>) {
    // DBML has only `increment` for an identity.
    if column.identity.take().is_some() {
        column.auto_increment = true;
    }
    // A key is never null.
    column.nullable &= !column.primary_key;
    if let ColumnType::NamedEnum {
        enum_id,
        array_dims,
    } = &column.column_type
        && !known_enum_ids.contains(enum_id)
    {
        // An enum that is gone has no name to write.
        column.column_type = ColumnType::Named {
            name: "enum".to_owned(),
            params: Vec::new(),
            array_dims: *array_dims,
            values: None,
        };
    }
    // A type without values is written without parentheses.
    if let ColumnType::Named { values, .. } = &mut column.column_type {
        values.take_if(|values| values.is_empty());
    }
    if let Some(ColumnDefault::Expression { value }) = &mut column.default {
        put_space_after_backslashes(value);
    }
    column.checks.iter_mut().for_each(keep_check_words);
}

fn keep_index_words(table: &mut Table) {
    let columns = &mut table.columns;
    table.indexes.retain_mut(|index| {
        clear_empty_text(&mut index.name);
        clear_empty_text(&mut index.method);
        index.parts.retain_mut(|part| match part {
            IndexPart::Column {
                column_id, length, ..
            } => {
                // DBML has no word for MySQL's prefix length.
                *length = None;
                // A column that the table does not have is written as its id, which names nothing.
                columns.iter().any(|column| column.id == *column_id)
            }
            IndexPart::Expression { expression, .. } => {
                put_space_after_backslashes(expression);
                true
            }
        });
        // The columns of a key are never null.
        for part in &index.parts {
            if let IndexPart::Column { column_id, .. } = part
                && index.kind == IndexKind::Primary
            {
                let key_columns = columns.iter_mut().filter(|column| column.id == *column_id);
                key_columns.for_each(|column| column.nullable = false);
            }
        }
        !index.parts.is_empty()
    });
}

/// Keeps the records' columns that the table has, with one value in each row for each of them.
fn keep_known_records(table: &mut Table) {
    let Some(records) = &mut table.records else {
        return;
    };
    let known_places: Vec<usize> = records
        .columns
        .iter()
        .enumerate()
        .filter(|(_, column_id)| table.columns.iter().any(|column| column.id == **column_id))
        .map(|(place, _)| place)
        .collect();
    records.columns = known_places
        .iter()
        .map(|place| records.columns[*place].clone())
        .collect();
    for row in &mut records.rows {
        *row = known_places
            .iter()
            .map(|place| row.get(*place).cloned().unwrap_or(RecordValue::Null))
            .collect();
        for value in row {
            if let RecordValue::Expression { expression } = value {
                put_space_after_backslashes(expression);
            }
        }
    }
    table.records.take_if(|records| records.columns.is_empty());
}

fn keep_known_relationships(schema: &mut SchemaSection) {
    let known_columns: HashMap<Id, Vec<Id>> = schema
        .tables
        .iter()
        .map(|table| {
            let column_ids = table.columns.iter().map(|column| column.id.clone());
            (table.id.clone(), column_ids.collect())
        })
        .collect();
    let is_known_end = |end: &RelationshipEnd| {
        known_columns
            .get(&end.table_id)
            .is_some_and(|known| end.column_ids.iter().all(|id| known.contains(id)))
    };
    let mut linked_before: HashSet<Vec<[Id; 2]>> = HashSet::new();
    schema.relationships.retain_mut(|relationship| {
        clear_empty_text(&mut relationship.name);
        clear_empty_text(&mut relationship.color);
        // A side without its table is not written, one without its column names nothing.
        if !is_known_end(&relationship.from) || !is_known_end(&relationship.to) {
            return false;
        }
        // Of two relationships on the same columns the reader keeps the first (D18, D21).
        let sorted_pairs = |first: &RelationshipEnd, second: &RelationshipEnd| {
            let pairs = first.column_ids.iter().zip(&second.column_ids);
            let mut pairs: Vec<[Id; 2]> = pairs
                .map(|(first_id, second_id)| [first_id.clone(), second_id.clone()])
                .collect();
            pairs.sort();
            pairs
        };
        let forward = sorted_pairs(&relationship.from, &relationship.to);
        let backward = sorted_pairs(&relationship.to, &relationship.from);
        linked_before.insert(forward.min(backward))
    });
}

/// The schema as JSON with its ids counted up in the order its objects stand in it.
pub(super) fn with_ids_by_order(schema: &SchemaSection) -> Value {
    fn collect_ids(value: &Value, new_ids: &mut HashMap<String, String>) {
        match value {
            Value::Object(fields) => {
                if let Some(Value::String(id)) = fields.get("id") {
                    let new_id = format!("object-{}", new_ids.len() + 1);
                    assert_eq!(new_ids.insert(id.clone(), new_id), None, "{id} twice");
                }
                fields
                    .values()
                    .for_each(|field| collect_ids(field, new_ids));
            }
            Value::Array(items) => items.iter().for_each(|item| collect_ids(item, new_ids)),
            _ => {}
        }
    }
    fn replace_ids(value: &mut Value, is_id: bool, new_ids: &HashMap<String, String>) {
        match value {
            Value::Object(fields) => {
                for (name, field) in fields.iter_mut() {
                    // The `columns` of records are ids, those of a table are objects.
                    let holds_ids = name.ends_with("_id")
                        || ["id", "column_ids", "columns"].contains(&name.as_str());
                    replace_ids(field, holds_ids, new_ids);
                }
            }
            Value::Array(items) => {
                for item in items {
                    replace_ids(item, is_id, new_ids);
                }
            }
            Value::String(id) if is_id => *id = new_ids[id.as_str()].clone(),
            _ => {}
        }
    }
    let mut value = serde_json::to_value(schema).expect("a value");
    let mut new_ids = HashMap::new();
    collect_ids(&value, &mut new_ids);
    replace_ids(&mut value, false, &new_ids);
    value
}

/// The first lines of JSON where the two schemas differ, with those before them.
pub(crate) fn first_difference(read: &SchemaSection, expected: &SchemaSection) -> Option<String> {
    let (read, expected) = (with_ids_by_order(read), with_ids_by_order(expected));
    if read == expected {
        return None;
    }
    let (read, expected) = (format!("{read:#}"), format!("{expected:#}"));
    let read_lines: Vec<&str> = read.lines().collect();
    let expected_lines: Vec<&str> = expected.lines().collect();
    let same_count = read_lines
        .iter()
        .zip(&expected_lines)
        .take_while(|(read_line, expected_line)| read_line == expected_line)
        .count();
    let lines_around = |lines: &[&str]| -> String {
        let around = lines.iter().skip(same_count.saturating_sub(12)).take(16);
        around.map(|line| format!("{line}\n")).collect()
    };
    Some(format!(
        "read:\n{}expected:\n{}",
        lines_around(&read_lines),
        lines_around(&expected_lines)
    ))
}

/// The schema with its relationships in the order of their `Ref` lines: a text with some of them in
/// columns has them in another order than the schema.
fn with_sorted_relationships(mut schema: SchemaSection) -> SchemaSection {
    let mut relationships = std::mem::take(&mut schema.relationships);
    let writer = DbmlWriter::new(&schema);
    relationships.sort_by_cached_key(|one| writer.relationship_line(one));
    schema.relationships = relationships;
    schema
}

/// `check_round_trip_as` for both places of a relationship (CM-13.2).
fn check_round_trip(name: &str, schema: &SchemaSection, dialect: Dialect) {
    check_round_trip_as(name, schema, dialect, CodeRelationships::Separate);
    let schema = with_sorted_relationships(schema.clone());
    check_round_trip_as(name, &schema, dialect, CodeRelationships::InColumn);
}

/// Writes and reads `schema`, and checks that nothing DBML can say was lost and that the text has
/// no error.
fn check_round_trip_as(
    name: &str,
    schema: &SchemaSection,
    dialect: Dialect,
    code_relationships: CodeRelationships,
) {
    let write_dbml = |schema: &SchemaSection| write_dbml_as(schema, code_relationships);
    let is_in_column = code_relationships == CodeRelationships::InColumn;
    let read_text = |text: &str| {
        let schema = map_to_schema(&parse(text), dialect).schema;
        if is_in_column {
            with_sorted_relationships(schema)
        } else {
            schema
        }
    };
    let first_text = write_dbml(schema);
    let first_read = read_text(&first_text);
    let mut sayable = as_dbml_can_say(schema.clone());
    if is_in_column {
        sayable = with_sorted_relationships(sayable);
    }
    let difference = first_difference(&first_read, &sayable);
    assert_eq!(difference, None, "{name}\n{first_text}");
    // The first text can name columns that are gone; the second one names only what there is.
    let second_text = write_dbml(&first_read);
    assert_eq!(second_text, write_dbml(&sayable), "{name}");
    let parsed = parse(&second_text);
    let mapped = map_to_schema(&parsed, dialect);
    let errors: Vec<String> = diagnose(&second_text, &parsed, &mapped, dialect)
        .into_iter()
        .filter(|diagnostic| diagnostic.severity == Severity::Error)
        .map(|diagnostic| diagnostic.message)
        .collect();
    assert_eq!(errors, Vec::<String>::new(), "{name}\n{second_text}");
    assert_eq!(write_dbml(&read_text(&second_text)), second_text, "{name}");
    // Only what a column's setting cannot say in full is left as a `Ref`.
    let fitting = first_read.relationships.iter();
    let fitting = fitting.filter(|one| is_in_column && fits_in_column(one));
    let ref_count = first_read.relationships.len() - fitting.count();
    let refs = blocks_at_the_top::<RelationshipSyntax>(&parsed.tree);
    assert_eq!(refs.count(), ref_count, "{name}\n{second_text}");
}

pub(crate) fn schema_in_json(text: &str) -> SchemaSection {
    let mut document: Value = serde_json::from_str(text).expect("a JSON document");
    // A file, and a fixture with a project, have the schema beside other fields.
    let schema = document.get_mut("schema").map(Value::take);
    serde_json::from_value(schema.unwrap_or(document)).expect("a schema")
}

// AC: CM-03.3, CM-13.2
#[test]
fn every_fixture_comes_back_from_its_text() {
    let documents = std::fs::read_dir(fixtures_folder().join("documents")).expect("the documents");
    let mut document_count = 0;
    for entry in documents {
        let path = entry.expect("a document").path();
        let text = std::fs::read_to_string(&path).expect("a UTF-8 document");
        let name = path.display().to_string();
        check_round_trip(&name, &schema_in_json(&text), Dialect::Postgresql);
        document_count += 1;
    }
    assert!(document_count > 50, "{document_count} documents");
    // `every-branch` and `every-field` have unsigned columns, which only MySQL and MariaDB read.
    let every_branch = include_str!("every-branch-schema.json");
    check_round_trip(
        "every-branch",
        &schema_in_json(every_branch),
        Dialect::Mysql,
    );
    let files = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/file-format/fixtures/valid");
    for (name, dialect) in [
        ("blog", Dialect::Postgresql),
        ("empty", Dialect::Mysql),
        ("every-field", Dialect::Mysql),
    ] {
        let text = std::fs::read_to_string(files.join(format!("{name}.dbts.json")));
        check_round_trip(name, &schema_in_json(&text.expect("a file")), dialect);
    }
}

/// Pieces that names, texts and expressions are made of: all that a quoted form has to escape, or
/// that means something outside one.
const TEXT_PIECES: &[&str] = &[
    "'",
    "''",
    "'''",
    "\"",
    "`",
    "\\",
    "\\\\",
    "\n",
    "\n\n",
    "\r",
    "\r\n",
    "\t",
    " ",
    "  ",
    "a",
    "n",
    "t",
    "u0020",
    "0",
    "é",
    "e\u{301}",
    "注",
    "🙂",
    "\u{0}",
    "\u{7}",
    "\u{8}",
    "\u{b}",
    "\u{c}",
    "\u{85}",
    "\u{2028}",
    "\u{feff}",
    "{",
    "}",
    "[",
    "]",
    "(",
    ")",
    ",",
    ":",
    ".",
    "//",
    "/*",
    "*/",
    "#",
    "Note:",
    "Table x {",
];

/// Names that a block, a setting or a value has too.
const KEYWORDS: &[&str] = &[
    "Table", "Ref", "Note", "note", "Enum", "Records", "indexes", "checks", "as", "Project", "pk",
    "null", "true", "use", "Dep",
];

/// Makes schemas from random numbers with a fixed seed, so a failure repeats.
pub(super) struct SchemaMaker {
    pub(super) random_state: u64,
    /// Numbers the ids and the names, so that no two are the same.
    pub(super) made_count: usize,
}

impl SchemaMaker {
    /// A number below `limit`, from a linear congruential generator.
    pub(super) fn below(&mut self, limit: usize) -> usize {
        self.random_state = self
            .random_state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (self.random_state >> 33) as usize % limit
    }

    pub(super) fn flag(&mut self) -> bool {
        self.below(2) == 0
    }

    fn one_of<Choice: Clone>(&mut self, choices: &[Choice]) -> Choice {
        choices[self.below(choices.len())].clone()
    }

    fn maybe<Made>(&mut self, make: impl FnOnce(&mut Self) -> Made) -> Option<Made> {
        self.flag().then(|| make(self))
    }

    /// Fewer than `limit` things.
    fn list<Made>(&mut self, limit: usize, mut make: impl FnMut(&mut Self) -> Made) -> Vec<Made> {
        (0..self.below(limit)).map(|_| make(self)).collect()
    }

    pub(super) fn id(&mut self) -> Id {
        self.made_count += 1;
        format!("made-{}", self.made_count)
    }

    fn text(&mut self) -> String {
        self.list(7, |maker| maker.one_of(TEXT_PIECES)).concat()
    }

    pub(super) fn name(&mut self) -> String {
        self.made_count += 1;
        let number = self.made_count;
        match self.below(3) {
            0 => format!("name_{number}"),
            1 => format!("{}x{number}x", self.text()),
            _ => format!("{}x{number}x{}", self.text(), self.text()),
        }
    }

    fn expression(&mut self) -> String {
        format!("{}f{}", self.text(), self.text())
    }

    fn number(&mut self) -> f64 {
        self.one_of(&[0.0, 1.0, -1.0, 2.5, -0.125, 1.25e-7, -3e-9, 1e21, -4.5e30])
    }

    fn color(&mut self) -> String {
        self.one_of(&["#ff0000", "#ABC", "#3498db"]).to_owned()
    }

    fn check(&mut self) -> Check {
        Check {
            id: self.id(),
            name: self.maybe(Self::text),
            expression: self.expression(),
        }
    }

    fn default_value(&mut self) -> ColumnDefault {
        match self.below(5) {
            0 => ColumnDefault::String { value: self.text() },
            1 => ColumnDefault::Number {
                value: self.number(),
            },
            2 => ColumnDefault::Boolean { value: self.flag() },
            3 => ColumnDefault::Null,
            _ => ColumnDefault::Expression {
                value: self.expression(),
            },
        }
    }

    fn record_value(&mut self) -> RecordValue {
        match self.default_value() {
            ColumnDefault::String { value } => RecordValue::Text(value),
            ColumnDefault::Number { value } => RecordValue::Number(value),
            ColumnDefault::Boolean { value } => RecordValue::Boolean(value),
            ColumnDefault::Null => RecordValue::Null,
            ColumnDefault::Expression { value } => RecordValue::Expression { expression: value },
        }
    }

    /// A type, and whether it is unsigned.
    fn column_type(&mut self, enums: &[Enum]) -> (ColumnType, bool) {
        let array_dims = self.one_of(&[0, 0, 0, 1, 2]);
        if self.flag() {
            let enum_id = self.one_of(enums).id;
            let column_type = ColumnType::NamedEnum {
                enum_id,
                array_dims,
            };
            return (column_type, false);
        }
        let number = TypeParameter::Number;
        let word = |text: &str| TypeParameter::Text(text.to_owned());
        let (name, params, values, takes_unsigned) = match self.below(6) {
            0 => ("bigint", vec![], None, true),
            1 => ("decimal", vec![number(10.0), number(2.0)], None, true),
            2 => ("varchar", vec![number(120.0)], None, false),
            3 => ("varchar", vec![word("max")], None, false),
            4 => {
                let name = self.one_of(&["enum", "set"]);
                (name, vec![], Some(self.list(4, Self::text)), false)
            }
            _ => {
                let name = self.one_of(&["my type", "odd\"name", "back\\slash", "Money", "a.b"]);
                (name, vec![], None, false)
            }
        };
        let column_type = ColumnType::Named {
            name: name.to_owned(),
            params,
            array_dims,
            values,
        };
        (column_type, takes_unsigned && self.flag())
    }

    fn column(&mut self, enums: &[Enum]) -> Column {
        let (column_type, unsigned) = self.column_type(enums);
        Column {
            id: self.id(),
            name: self.name(),
            column_type,
            nullable: self.flag(),
            primary_key: self.below(4) == 0,
            unique: self.flag(),
            auto_increment: self.flag(),
            identity: None,
            unsigned,
            default: self.maybe(Self::default_value),
            checks: self.list(3, Self::check),
            comment: self.text(),
        }
    }

    fn index_part(&mut self, column_ids: &[Id]) -> IndexPart {
        let order = self.one_of(&[SortOrder::Asc, SortOrder::Desc]);
        if self.flag() {
            return IndexPart::Expression {
                expression: self.expression(),
                order,
            };
        }
        IndexPart::Column {
            column_id: self.one_of(column_ids),
            order,
            length: None,
        }
    }

    fn index(&mut self, column_ids: &[Id]) -> Index {
        let mut parts = vec![self.index_part(column_ids)];
        parts.extend(self.maybe(|maker| maker.index_part(column_ids)));
        let methods = ["btree", "my 'method'", "a\\\n"];
        Index {
            id: self.id(),
            name: self.maybe(Self::text),
            kind: self.one_of(&[IndexKind::Index, IndexKind::Unique, IndexKind::Primary]),
            method: self.maybe(|maker| maker.one_of(&methods).to_owned()),
            parts,
            comment: self.text(),
        }
    }

    fn table(&mut self, schemas: &[Schema], enums: &[Enum], groups: &[Group]) -> Table {
        let mut columns = vec![self.column(enums)];
        columns.extend(self.list(4, |maker| maker.column(enums)));
        if self.flag() {
            columns[0].name = self.one_of(KEYWORDS).to_owned();
        }
        let column_ids: Vec<Id> = columns.iter().map(|column| column.id.clone()).collect();
        let group_place = self.below(groups.len() + 1);
        Table {
            id: self.id(),
            schema_id: self.schema_id(schemas),
            name: self.name(),
            alias: self.maybe(Self::name),
            comment: self.text(),
            color: self.maybe(Self::color),
            group_id: groups.get(group_place).map(|group| group.id.clone()),
            columns,
            indexes: self.list(3, |maker| maker.index(&column_ids)),
            checks: self.list(3, Self::check),
            records: self.maybe(|maker| Records {
                rows: maker.list(4, |maker| {
                    column_ids.iter().map(|_| maker.record_value()).collect()
                }),
                columns: column_ids.clone(),
            }),
        }
    }

    fn schema_id(&mut self, schemas: &[Schema]) -> Option<Id> {
        let place = self.below(schemas.len() + 1);
        schemas.get(place).map(|namespace| namespace.id.clone())
    }

    fn relationship_end(&mut self, tables: &[Table], column_count: usize) -> RelationshipEnd {
        let table = self.one_of(tables);
        RelationshipEnd {
            column_ids: (0..column_count)
                .map(|_| self.one_of(&table.columns).id)
                .collect(),
            table_id: table.id,
        }
    }

    fn relationship(&mut self, tables: &[Table]) -> Relationship {
        let column_count = 1 + self.below(2);
        let actions = [
            ReferentialAction::Cascade,
            ReferentialAction::Restrict,
            ReferentialAction::SetNull,
            ReferentialAction::SetDefault,
            ReferentialAction::NoAction,
        ];
        let kinds = [
            RelationshipKind::ManyToOne,
            RelationshipKind::OneToOne,
            RelationshipKind::ManyToMany,
        ];
        Relationship {
            id: self.id(),
            name: self.maybe(Self::text),
            kind: self.one_of(&kinds),
            from: self.relationship_end(tables, column_count),
            to: self.relationship_end(tables, column_count),
            from_optional: self.flag(),
            to_optional: self.flag(),
            on_delete: self.maybe(|maker| maker.one_of(&actions)),
            on_update: self.maybe(|maker| maker.one_of(&actions)),
            color: self.maybe(Self::color),
            comment: self.text(),
        }
    }

    fn new_enum(&mut self, schema_id: Option<Id>, name: String) -> Enum {
        Enum {
            id: self.id(),
            schema_id,
            name,
            values: self.list(3, |maker| EnumValue {
                name: maker.name(),
                comment: maker.text(),
            }),
            comment: self.text(),
        }
    }

    /// One enum with a name of its own, and one name that several schemas and the diagram's own
    /// can have.
    fn enums(&mut self, schemas: &[Schema]) -> Vec<Enum> {
        let (own_schema_id, own_name) = (self.schema_id(schemas), self.name());
        let mut enums = vec![self.new_enum(own_schema_id, own_name)];
        let shared_name = self.name();
        let schema_ids = schemas.iter().map(|namespace| Some(namespace.id.clone()));
        for schema_id in schema_ids.chain([None]) {
            enums.extend(self.maybe(|maker| maker.new_enum(schema_id, shared_name.clone())));
        }
        enums
    }

    pub(super) fn schema(&mut self) -> SchemaSection {
        let schemas = self.list(3, |maker| Schema {
            id: maker.id(),
            name: maker.name(),
            comment: maker.text(),
        });
        let enums = self.enums(&schemas);
        let groups = self.list(3, |maker| Group {
            id: maker.id(),
            name: maker.name(),
            color: maker.maybe(Self::color),
            comment: maker.text(),
        });
        let mut tables = vec![self.table(&schemas, &enums, &groups)];
        tables.extend(self.list(2, |maker| maker.table(&schemas, &enums, &groups)));
        SchemaSection {
            relationships: self.list(3, |maker| maker.relationship(&tables)),
            notes: self.list(3, |maker| Note {
                id: maker.id(),
                name: maker.maybe(Self::text),
                content: maker.text(),
                color: "blue".to_owned(),
                font_size: FontSize::L,
                group_id: None,
            }),
            schemas,
            enums,
            tables,
            groups,
        }
    }
}

/// `DBML_ROUND_TRIPS=50000` tries that many schemas, for a longer search after a change.
// AC: CM-03.3
#[test]
fn random_schemas_come_back_from_their_text() {
    let schema_count: usize = std::env::var("DBML_ROUND_TRIPS")
        .ok()
        .and_then(|count| count.parse().ok())
        .unwrap_or(1_500);
    let mut maker = SchemaMaker {
        random_state: 20_261_223,
        made_count: 0,
    };
    for position in 0..schema_count {
        let schema = maker.schema();
        check_round_trip(&format!("schema {position}"), &schema, Dialect::Mysql);
    }
}
