//! The indexes and foreign keys of the AdonisJS migrations (EX-05.3): the Knex calls that make them,
//! and SQL for what Knex cannot write.

use super::columns::raw_call;
use super::knex_dialects::{IndexMethodArgument, KnexDialect};
use super::typescript_text::{typescript_comment_lines, typescript_names, typescript_text};
use crate::export::laravel::column_types::{INDEX_METHOD, LaravelDialect, SQL_METHOD};
use crate::export::laravel::keys::{KeyNames, column_names_of, plain_column_names};
use crate::export::migration_order::ForeignKey;
use crate::export::sql::{SqlWriter, written_action_words};
use crate::model::{Index, IndexKind, ReferentialAction, Relationship, Table};

/// What every statement is written from.
pub(super) struct MigrationContext<'document> {
    pub knex: &'static KnexDialect,
    pub laravel: &'static LaravelDialect,
    pub writer: SqlWriter<'document>,
    pub names: KeyNames<'document>,
}

/// The name Knex gives a key without one: that of the table without its schema, in small letters.
pub(super) fn implied_knex_name(
    table: &Table,
    _writer: &SqlWriter<'_>,
    column_names: &[&str],
    suffix: &str,
) -> String {
    format!(
        "{}_{}_{suffix}",
        table.name.replace(['-', '.'], "_"),
        column_names.join("_")
    )
    .to_lowercase()
}

/// Lines inside the callback of the table, and statements that follow it.
#[derive(Default)]
pub(super) struct KeyStatements {
    pub in_table: Vec<String>,
    pub after: Vec<String>,
}

impl MigrationContext<'_> {
    /// `this.schema.raw('...')` for one SQL statement, without the `;` it may end with.
    pub(super) fn raw_statement(&self, sql: &str) -> String {
        let sql = sql.strip_suffix(';').unwrap_or(sql);
        format!(
            "this.schema.raw({})",
            typescript_text(&self.knex.sent_sql(sql))
        )
    }

    /// Whether Knex reads the name of the table or its schema otherwise.
    pub(super) fn is_table_name_changed(&self, table: &Table) -> bool {
        self.knex.is_name_changed(&table.name)
            || self
                .writer
                .schema_name(table.schema_id.as_ref())
                .is_some_and(|schema_name| self.knex.is_name_changed(schema_name))
    }

    /// Whether Knex reads every name of the foreign key but its own table's as it is.
    pub(super) fn is_foreign_key_writable(
        &self,
        from: &Table,
        foreign_key: &ForeignKey<'_>,
    ) -> bool {
        let ForeignKey { relationship, to } = foreign_key;
        let mut names = column_names_of(from, &relationship.from.column_ids);
        names.extend(column_names_of(to, &relationship.to.column_ids));
        names.push(self.names.foreign_key(relationship));
        !self.is_table_name_changed(to)
            && !names
                .into_iter()
                .any(|name| self.knex.is_name_changed(name))
    }

    /// `.inTable('users').withKeyName('...').onDelete('CASCADE')`: what follows `references()`.
    fn referenced_table_calls(&self, foreign_key: &ForeignKey<'_>, key_name: &str) -> String {
        let ForeignKey { relationship, to } = foreign_key;
        let sql = self.laravel.sql;
        let table_name = match self.writer.schema_name(to.schema_id.as_ref()) {
            Some(schema_name) => format!("{schema_name}.{}", to.name),
            None => to.name.clone(),
        };
        let action_call = |method: &str, action: Option<ReferentialAction>| {
            action.map_or_else(String::new, |action| {
                format!(".{method}('{}')", written_action_words(action, sql))
            })
        };
        format!(
            ".inTable({}){key_name}{}{}",
            typescript_text(&table_name),
            action_call("onDelete", relationship.on_delete),
            action_call("onUpdate", relationship.on_update)
        )
    }

    /// The name of a foreign key as an argument, `None` when Knex makes the same one.
    fn foreign_key_argument(&self, relationship: &Relationship) -> Option<String> {
        self.names
            .foreign_keys
            .get(relationship.id.as_str())
            .filter(|key_name| !key_name.is_implied)
            .map(|key_name| typescript_text(&key_name.name))
    }

    /// `.references('id').inTable('users')` on the column that holds the key.
    pub(super) fn references_calls(&self, foreign_key: &ForeignKey<'_>) -> String {
        let ForeignKey { relationship, to } = foreign_key;
        let key_name = self
            .foreign_key_argument(relationship)
            .map_or_else(String::new, |name| format!(".withKeyName({name})"));
        format!(
            ".references({}){}",
            typescript_names(&column_names_of(to, &relationship.to.column_ids)),
            self.referenced_table_calls(foreign_key, &key_name)
        )
    }

    /// `table.foreign('user_id').references('id').inTable('users')`.
    pub(super) fn foreign_key_call(&self, from: &Table, foreign_key: &ForeignKey<'_>) -> String {
        let ForeignKey { relationship, to } = foreign_key;
        let name = self
            .foreign_key_argument(relationship)
            .map_or_else(String::new, |name| format!(", {name}"));
        format!(
            "table.foreign({}{name}).references({}){}",
            typescript_names(&column_names_of(from, &relationship.from.column_ids)),
            typescript_names(&column_names_of(to, &relationship.to.column_ids)),
            self.referenced_table_calls(foreign_key, "")
        )
    }

    /// The foreign key as SQL, with its name.
    pub(super) fn foreign_key_sql(&self, from: &Table, relationship: &Relationship) -> String {
        let named = Relationship {
            name: Some(self.names.foreign_key(relationship).to_owned()),
            ..relationship.clone()
        };
        let clause = self.writer.foreign_key_clause(&named).unwrap_or_default();
        self.raw_statement(&format!(
            "ALTER TABLE {} ADD {clause}",
            self.writer.table_name(from)
        ))
    }

    pub(super) fn index_statements(&self, table: &Table, index: &Index) -> KeyStatements {
        let Self {
            laravel, writer, ..
        } = self;
        if writer.is_left_out(table, index) {
            return KeyStatements {
                in_table: typescript_comment_lines(&writer.left_out_index_text(table, index)),
                after: Vec::new(),
            };
        }
        let name = self
            .names
            .index(table, index)
            .map_or_else(|| writer.index_name(table, index), str::to_owned);
        let mut lines = if laravel.sql.comment_lines() && !index.comment.is_empty() {
            typescript_comment_lines(&index.comment)
        } else {
            Vec::new()
        };
        if let Some(call) = self.index_call(table, index, &name) {
            lines.push(call);
            return KeyStatements {
                in_table: lines,
                after: Vec::new(),
            };
        }
        lines.push(self.raw_statement(&writer.add_index_statement(table, index, &name)));
        KeyStatements {
            in_table: Vec::new(),
            after: lines,
        }
    }

    /// `table.index()` or `table.unique()`, `None` for an index only SQL can write.
    fn index_call(&self, table: &Table, index: &Index, name: &str) -> Option<String> {
        let Self {
            knex,
            laravel,
            writer,
            ..
        } = self;
        let index_method = index.method.as_deref().unwrap_or_default().to_lowercase();
        let made_by = (laravel.index_method)(&index_method);
        let is_plain_method = made_by.method == INDEX_METHOD;
        let is_unique = index.kind == IndexKind::Unique && is_plain_method;
        // Knex has no comment for an index, which MySQL keeps for all but the special ones.
        let loses_comment =
            !index.comment.is_empty() && laravel.sql.comments_inline() && is_plain_method;
        if loses_comment
            || made_by.method == SQL_METHOD
            || writer.is_unique_key_with_nulls(table, index)
            || knex.is_name_changed(name)
        {
            return None;
        }
        let columns = match plain_column_names(table, index, writer) {
            Some(column_names) => typescript_names(&column_names),
            None if is_unique && !knex.takes_raw_unique_parts => return None,
            None => {
                let parts = knex.sent_sql(&writer.index_parts(table, index));
                format!("[{}]", raw_call(&parts))
            }
        };
        let name = typescript_text(name);
        let algorithm = made_by.algorithm.map(typescript_text);
        if is_unique {
            let engine = algorithm
                .filter(|_| knex.index_method_argument == IndexMethodArgument::Option)
                .map_or_else(String::new, |algorithm| {
                    format!(", storageEngineIndexType: {algorithm}")
                });
            let constraint = if knex.has_filtered_unique_keys {
                ", useConstraint: true"
            } else {
                ""
            };
            return Some(format!(
                "table.unique({columns}, {{ indexName: {name}{engine}{constraint} }})"
            ));
        }
        let option = if is_plain_method {
            algorithm.map(|algorithm| match knex.index_method_argument {
                IndexMethodArgument::Option => {
                    format!("{{ storageEngineIndexType: {algorithm} }}")
                }
                IndexMethodArgument::Text => algorithm,
            })
        } else {
            Some(format!("'{}'", index_method.to_uppercase()))
        }
        .map_or_else(String::new, |option| format!(", {option}"));
        Some(format!("table.index({columns}, {name}{option})"))
    }
}
