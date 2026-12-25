//! The indexes and foreign keys of the Laravel migrations (EX-03.3; `laravel-keys.ts`): their
//! names, the Blueprint calls that make them, and SQL for what Blueprint cannot write.

use std::collections::{HashMap, HashSet};

use super::column_types::{INDEX_METHOD, LaravelDialect, SQL_METHOD};
use super::migration_file::{database_statement, free_name, has_placeholder};
use super::php_text::{php_comment_lines, php_text, php_text_list};
use crate::export::migration_order::is_foreign_key;
use crate::export::primary_key::{ordered_key_column_ids, primary_key_name};
use crate::export::sql::{SqlDialect, SqlWriter, written_action_words};
use crate::index_names::shortened_name;
use crate::model::{
    Diagram, Id, Index, IndexKind, IndexPart, ReferentialAction, Relationship, SortOrder, Table,
};

/// The name of a unique column or a foreign key.
pub(in crate::export) struct KeyName {
    pub name: String,
    /// Laravel makes the same name itself.
    pub is_implied: bool,
}

/// The names of all keys.
pub(in crate::export) struct KeyNames<'document> {
    /// By table and index id.
    indexes: HashMap<(&'document str, &'document str), String>,
    /// The names of the columns' own unique keys, by table and column id.
    pub unique_columns: HashMap<(&'document str, &'document str), KeyName>,
    /// The names of the primary keys by table id, for the databases where Laravel writes them.
    pub primary_keys: HashMap<&'document str, KeyName>,
    /// By relationship id; left out where the database keeps no names of foreign keys and it has
    /// none (SQLite).
    pub foreign_keys: HashMap<&'document str, KeyName>,
}

/// What every statement is written from.
pub(super) struct MigrationContext<'document> {
    pub laravel: &'static LaravelDialect,
    pub writer: SqlWriter<'document>,
    pub names: KeyNames<'document>,
}

/// The table as Laravel's methods take it, with its schema.
pub(super) fn table_reference(table: &Table, writer: &SqlWriter<'_>) -> String {
    match writer.schema_name(table.schema_id.as_ref()) {
        Some(schema_name) => format!("{schema_name}.{}", table.name),
        None => table.name.clone(),
    }
}

/// Whether Laravel reads the name of a table or schema as more than one name.
fn is_split_table_name(name: &str) -> bool {
    name == "*" || name.contains('.') || name.to_ascii_lowercase().contains(" as ")
}

/// Whether Laravel reads the name of a column, index or foreign key as more than one name.
pub(super) fn is_split_name(name: &str) -> bool {
    is_split_table_name(name) || name.contains("->")
}

pub(super) fn is_split_table(table: &Table, writer: &SqlWriter<'_>) -> bool {
    is_split_table_name(&table.name)
        || writer
            .schema_name(table.schema_id.as_ref())
            .is_some_and(is_split_table_name)
}

pub(in crate::export) fn column_names_of<'table>(
    table: &'table Table,
    column_ids: &'table [Id],
) -> Vec<&'table str> {
    column_ids
        .iter()
        .map(|column_id| {
            table
                .columns
                .iter()
                .find(|column| column.id == *column_id)
                .map_or(column_id.as_str(), |column| column.name.as_str())
        })
        .collect()
}

/// One name as a text, several as a list.
pub(super) fn php_names(names: &[&str]) -> String {
    match names {
        [name] => php_text(name),
        _ => php_text_list(names),
    }
}

/// How a framework names the key of a table's columns that has none: the table, the columns and what
/// the name ends in.
pub(in crate::export) type ImpliedKeyName = fn(&Table, &SqlWriter<'_>, &[&str], &str) -> String;

/// The name Laravel gives a key of the table without one.
pub(super) fn implied_table_name(
    table: &Table,
    writer: &SqlWriter<'_>,
    column_names: &[&str],
    suffix: &str,
) -> String {
    implied_name(&table_reference(table, writer), column_names, suffix)
}

/// The name Laravel gives a key without one.
pub(in crate::export) fn implied_name(
    table_name: &str,
    column_names: &[&str],
    suffix: &str,
) -> String {
    format!("{table_name}_{}_{suffix}", column_names.join("_"))
        .to_ascii_lowercase()
        .replace(['-', '.'], "_")
}

/// The name of a key without one: the framework's own, cut to the database's limit and numbered when
/// another key has it.
fn implied_key_name(
    table: &Table,
    column_names: &[&str],
    suffix: &str,
    writer: &SqlWriter<'_>,
    implied_name: ImpliedKeyName,
    taken_names: &mut HashSet<String>,
) -> KeyName {
    let implied = implied_name(table, writer, column_names, suffix);
    let shortened = shortened_name(&implied, writer.sql.maximum_name_length());
    let name = free_name(&shortened, taken_names);
    KeyName {
        is_implied: name == implied,
        name,
    }
}

impl<'document> KeyNames<'document> {
    /// The names the keys have, those of the SQL export for indexes without one, and the
    /// framework's own for the rest.
    pub(in crate::export) fn new(
        document: &'document Diagram,
        writer: &SqlWriter<'document>,
        implied_name: ImpliedKeyName,
    ) -> Self {
        let tables = &document.schema.tables;
        let mut taken_index_names: HashSet<String> = tables
            .iter()
            .map(|table| table.name.to_lowercase())
            .collect();
        let mut indexes = HashMap::new();
        let mut unique_keys_in_tables = Vec::new();
        for table in tables {
            for index in &table.indexes {
                if index.kind == IndexKind::Primary {
                    continue;
                }
                if writer.is_unique_key_in_table(index) {
                    unique_keys_in_tables.push((table, index));
                    continue;
                }
                let name = writer.index_name(table, index);
                taken_index_names.insert(name.to_lowercase());
                indexes.insert((table.id.as_str(), index.id.as_str()), name);
            }
        }
        // Laravel makes these an index of their own, whose name is global like the others.
        for (table, index) in unique_keys_in_tables {
            let name = free_name(&writer.index_name(table, index), &mut taken_index_names);
            indexes.insert((table.id.as_str(), index.id.as_str()), name);
        }
        let mut unique_columns = HashMap::new();
        for table in tables {
            for column in &table.columns {
                if column.unique && !column.primary_key {
                    let name = implied_key_name(
                        table,
                        &[&column.name],
                        "unique",
                        writer,
                        implied_name,
                        &mut taken_index_names,
                    );
                    unique_columns.insert((table.id.as_str(), column.id.as_str()), name);
                }
            }
        }
        Self {
            indexes,
            unique_columns,
            primary_keys: primary_key_names(tables, writer, implied_name),
            foreign_keys: foreign_key_names(document, writer, implied_name),
        }
    }

    /// The name of an index that is not the primary one.
    pub(in crate::export) fn index<'names>(
        &'names self,
        table: &'names Table,
        index: &'names Index,
    ) -> Option<&'names str> {
        self.indexes
            .get(&(table.id.as_str(), index.id.as_str()))
            .map(String::as_str)
    }

    /// The name of a foreign key, empty when the database keeps none.
    pub(in crate::export) fn foreign_key(&self, relationship: &Relationship) -> &str {
        self.foreign_keys
            .get(relationship.id.as_str())
            .map_or("", |key_name| key_name.name.as_str())
    }

    /// The argument that gives a foreign key its name, none when Laravel makes the same one.
    fn foreign_key_argument(&self, relationship: &Relationship) -> Option<String> {
        self.foreign_keys
            .get(relationship.id.as_str())
            .filter(|key_name| !key_name.is_implied)
            .map(|key_name| php_text(&key_name.name))
    }
}

/// The name a relationship has of its own.
pub(in crate::export) fn own_name(relationship: &Relationship) -> Option<&str> {
    relationship.name.as_deref().filter(|name| !name.is_empty())
}

fn primary_key_names<'document>(
    tables: &'document [Table],
    writer: &SqlWriter<'document>,
    implied_name: ImpliedKeyName,
) -> HashMap<&'document str, KeyName> {
    let mut taken_names: HashSet<String> = tables
        .iter()
        .filter_map(primary_key_name)
        .map(str::to_lowercase)
        .collect();
    tables
        .iter()
        .map(|table| {
            let key_name = if let Some(name) = primary_key_name(table) {
                KeyName {
                    name: name.to_owned(),
                    is_implied: false,
                }
            } else {
                let column_ids = ordered_key_column_ids(table, writer.sql);
                let column_names = column_names_of(table, &column_ids);
                implied_key_name(
                    table,
                    &column_names,
                    "primary",
                    writer,
                    implied_name,
                    &mut taken_names,
                )
            };
            (table.id.as_str(), key_name)
        })
        .collect()
}

fn foreign_key_names<'document>(
    document: &'document Diagram,
    writer: &SqlWriter<'document>,
    implied_name: ImpliedKeyName,
) -> HashMap<&'document str, KeyName> {
    let foreign_keys = || {
        document
            .schema
            .relationships
            .iter()
            .filter(|relationship| is_foreign_key(relationship))
    };
    let mut taken_names: HashSet<String> = foreign_keys()
        .filter_map(own_name)
        .map(str::to_lowercase)
        .collect();
    let mut names = HashMap::new();
    for relationship in foreign_keys() {
        let key_name = if let Some(name) = own_name(relationship) {
            KeyName {
                name: name.to_owned(),
                is_implied: false,
            }
        } else {
            let from = writer.tables.get(relationship.from.table_id.as_str());
            let Some(from) = from.filter(|_| !writer.sql.foreign_keys_in_table()) else {
                continue;
            };
            let column_names = column_names_of(from, &relationship.from.column_ids);
            implied_key_name(
                from,
                &column_names,
                "foreign",
                writer,
                implied_name,
                &mut taken_names,
            )
        };
        names.insert(relationship.id.as_str(), key_name);
    }
    names
}

/// The names of an index's columns, or `None` when a part says more than its column.
pub(in crate::export) fn plain_column_names<'table>(
    table: &'table Table,
    index: &'table Index,
    writer: &SqlWriter<'_>,
) -> Option<Vec<&'table str>> {
    index
        .parts
        .iter()
        .map(|part| match part {
            IndexPart::Column {
                column_id,
                order: SortOrder::Asc,
                length,
            } if length.is_none() || !writer.sql.writes_index_prefix_length() => {
                column_names_of(table, std::slice::from_ref(column_id)).pop()
            }
            _ => None,
        })
        .collect()
}

/// Lines inside the table's closure, and statements that follow it.
#[derive(Default)]
pub(super) struct KeyStatements {
    pub in_table: Vec<String>,
    pub after: Vec<String>,
}

pub(super) fn index_statements(
    table: &Table,
    index: &Index,
    context: &MigrationContext<'_>,
) -> KeyStatements {
    let MigrationContext {
        laravel,
        writer,
        names,
    } = context;
    if writer.is_left_out(table, index) {
        return KeyStatements {
            in_table: php_comment_lines(&writer.left_out_index_text(table, index)),
            after: Vec::new(),
        };
    }
    let name = names
        .index(table, index)
        .map_or_else(|| writer.index_name(table, index), str::to_owned);
    let mut lines = if laravel.sql.comment_lines() && !index.comment.is_empty() {
        php_comment_lines(&index.comment)
    } else {
        Vec::new()
    };
    let index_method = index.method.as_deref().unwrap_or_default().to_lowercase();
    let made_by = (laravel.index_method)(&index_method);
    let is_plain_method = made_by.method == INDEX_METHOD;
    let is_unique = index.kind == IndexKind::Unique && is_plain_method;
    // Blueprint has no comment for an index, which MySQL keeps for all but the special ones.
    let loses_comment =
        !index.comment.is_empty() && laravel.sql.comments_inline() && is_plain_method;
    let is_in_sql = made_by.method == SQL_METHOD || writer.is_unique_key_with_nulls(table, index);
    if !loses_comment && !is_in_sql && !is_split_name(&name) {
        let call = if let Some(column_names) = plain_column_names(table, index, writer) {
            let algorithm = made_by.algorithm.map_or_else(String::new, |algorithm| {
                format!(", {}", php_text(algorithm))
            });
            Some(format!(
                "$table->{}({}, {}{algorithm});",
                if is_unique { "unique" } else { made_by.method },
                php_names(&column_names),
                php_text(&name)
            ))
        } else if !is_unique && is_plain_method && made_by.algorithm.is_none() {
            let parts = writer.index_parts(table, index);
            (!has_placeholder(&parts)).then(|| {
                format!(
                    "$table->rawIndex({}, {});",
                    php_text(&parts),
                    php_text(&name)
                )
            })
        } else {
            None
        };
        if let Some(call) = call {
            lines.push(call);
            return KeyStatements {
                in_table: lines,
                after: Vec::new(),
            };
        }
    }
    lines.push(database_statement(
        &writer.add_index_statement(table, index, &name),
    ));
    KeyStatements {
        in_table: Vec::new(),
        after: lines,
    }
}

/// `->onDelete('cascade')->onUpdate('set null')`, each when the foreign key has it.
fn action_calls(relationship: &Relationship, sql: &dyn SqlDialect) -> String {
    let call = |method: &str, action: Option<ReferentialAction>| {
        action.map_or_else(String::new, |action| {
            let words = written_action_words(action, sql).to_ascii_lowercase();
            format!("->{method}({})", php_text(&words))
        })
    };
    format!(
        "{}{}",
        call("onDelete", relationship.on_delete),
        call("onUpdate", relationship.on_update)
    )
}

/// Whether Laravel reads every name of the foreign key as one name.
pub(super) fn is_foreign_key_writable(
    relationship: &Relationship,
    to: &Table,
    context: &MigrationContext<'_>,
) -> bool {
    !is_split_table(to, &context.writer)
        && !column_names_of(to, &relationship.to.column_ids)
            .into_iter()
            .any(is_split_name)
        && !is_split_name(context.names.foreign_key(relationship))
}

/// `$table->foreign('user_id')->references('id')->on('users');`.
pub(super) fn foreign_key_call(
    relationship: &Relationship,
    from: &Table,
    to: &Table,
    context: &MigrationContext<'_>,
) -> String {
    let name = context
        .names
        .foreign_key_argument(relationship)
        .map_or_else(String::new, |name| format!(", {name}"));
    format!(
        "$table->foreign({}{name})->references({})->on({}){};",
        php_names(&column_names_of(from, &relationship.from.column_ids)),
        php_names(&column_names_of(to, &relationship.to.column_ids)),
        php_text(&table_reference(to, &context.writer)),
        action_calls(relationship, context.laravel.sql)
    )
}

/// What makes a `foreignId()` column a foreign key to the `id` of a table.
pub(super) fn constrained_calls(
    relationship: &Relationship,
    to: &Table,
    context: &MigrationContext<'_>,
) -> String {
    let name = context
        .names
        .foreign_key_argument(relationship)
        .map_or_else(String::new, |name| format!(", 'id', {name}"));
    format!(
        "->constrained({}{name}){}",
        php_text(&table_reference(to, &context.writer)),
        action_calls(relationship, context.laravel.sql)
    )
}

/// The foreign key as SQL, with its name.
pub(super) fn foreign_key_sql(
    relationship: &Relationship,
    from: &Table,
    context: &MigrationContext<'_>,
) -> String {
    let named = Relationship {
        name: Some(context.names.foreign_key(relationship).to_owned()),
        ..relationship.clone()
    };
    let clause = context
        .writer
        .foreign_key_clause(&named)
        .unwrap_or_default();
    database_statement(&format!(
        "ALTER TABLE {} ADD {clause}",
        context.writer.table_name(from)
    ))
}
