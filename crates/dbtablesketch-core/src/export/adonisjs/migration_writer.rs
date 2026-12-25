//! The migrations of a diagram (EX-05): one per table in the order of their foreign keys, before
//! them the schemas and the enum types of PostgreSQL, and after them the foreign keys of cycles.
//! What Knex cannot write is SQL as the SQL export writes it.

use std::collections::HashSet;

use super::columns::{KnexColumn, KnexColumnContext, NativeEnum, knex_column};
use super::keys::{KeyStatements, MigrationContext, implied_knex_name};
use super::knex_dialects::KnexDialect;
use super::migration_file::{CodeBlock, Migration, indented};
use super::typescript_text::{typescript_comment_lines, typescript_names, typescript_text};
use crate::export::laravel::column_types::LaravelDialect;
use crate::export::laravel::columns::is_primary_key_in_sql;
use crate::export::laravel::keys::{KeyNames, column_names_of};
use crate::export::migration_order::{
    ForeignKey, MigrationOrder, TableChanges, counts_outside_primary_key,
};
use crate::export::primary_key::{
    ordered_key_column_ids, primary_key_column_ids, primary_key_name,
};
use crate::export::sql::SqlWriter;
use crate::index_names::shortened_name;
use crate::model::{Column, ColumnType, Diagram, Id, IndexKind, Table};

/// The foreign keys of a table, by where its file writes them.
#[derive(Default)]
struct PlacedForeignKeys<'document> {
    in_table: Vec<ForeignKey<'document>>,
    /// To the table itself, once its keys are there.
    after_table: Vec<ForeignKey<'document>>,
    /// With names only SQL can write.
    in_sql: Vec<ForeignKey<'document>>,
}

pub(super) struct MigrationWriter<'document> {
    context: MigrationContext<'document>,
    document: &'document Diagram,
    version_name: &'static str,
    changes: TableChanges<'document>,
    order: MigrationOrder<'document>,
}

impl<'document> MigrationWriter<'document> {
    pub(super) fn new(
        document: &'document Diagram,
        whole_document: &'document Diagram,
        knex: &'static KnexDialect,
        laravel: &'static LaravelDialect,
        version_name: &'static str,
    ) -> Self {
        let writer = SqlWriter::new(document, laravel.sql);
        let names = KeyNames::new(document, &writer, implied_knex_name);
        Self {
            context: MigrationContext {
                knex,
                laravel,
                writer,
                names,
            },
            document,
            version_name,
            changes: TableChanges::new(whole_document),
            order: MigrationOrder::new(document, laravel.sql),
        }
    }

    pub(super) fn migrations(&self) -> Vec<Migration> {
        let mut migrations = Vec::with_capacity(self.order.tables.len() + 2);
        migrations.extend(self.schemas_and_types());
        let tables = self.order.tables.iter();
        migrations.extend(tables.map(|table| self.table_migration(table)));
        migrations.extend(self.late_foreign_keys_migration());
        migrations
    }

    fn header_comments(&self) -> Vec<String> {
        vec![
            self.document.name.clone(),
            format!(
                "{} migration for {}, exported from DBTableSketch",
                self.version_name,
                self.document.dialect.display_name()
            ),
        ]
    }

    fn raw_statements(&self, statements: &[String]) -> CodeBlock {
        statements
            .iter()
            .map(|statement| self.context.raw_statement(statement))
            .collect()
    }

    fn schemas_and_types(&self) -> Option<Migration> {
        let MigrationContext {
            laravel, writer, ..
        } = &self.context;
        let schemas = self.document.schema.schemas.iter();
        let schemas: Vec<String> = schemas.flat_map(laravel.schema_statements).collect();
        let types = writer.enum_type_statements();
        if schemas.is_empty() && types.is_empty() {
            return None;
        }
        let schemas_stay = if schemas.is_empty() {
            Vec::new()
        } else {
            vec!["// The schemas stay, since they may hold other tables".to_owned()]
        };
        Some(Migration {
            name: "create_schemas_and_types".to_owned(),
            comments: self.header_comments(),
            table_name: None,
            up: vec![self.raw_statements(&schemas), self.raw_statements(&types)],
            down: vec![
                self.raw_statements(&writer.drop_type_statements()),
                schemas_stay,
            ],
        })
    }

    /// `this.schema`, in the table's schema when it has one.
    fn schema_builder(&self, table: &Table) -> String {
        let schema_name = self.context.writer.schema_name(table.schema_id.as_ref());
        schema_name.map_or_else(
            || "this.schema".to_owned(),
            |schema_name| format!("this.schema.withSchema({})", typescript_text(schema_name)),
        )
    }

    /// `this.schema.createTable(this.tableName, (table) => { ... })`, given the method and how the
    /// table is named.
    fn table_call(
        &self,
        method: &str,
        table: &Table,
        table_name: &str,
        lines: &[String],
    ) -> CodeBlock {
        let builder = self.schema_builder(table);
        if lines.is_empty() {
            return vec![format!("{builder}.{method}({table_name}, () => {{}})")];
        }
        let mut call = vec![format!("{builder}.{method}({table_name}, (table) => {{")];
        call.extend(indented(lines, 1));
        call.push("})".to_owned());
        call
    }

    fn foreign_key_calls(&self, table: &Table, foreign_keys: &[ForeignKey<'_>]) -> Vec<String> {
        foreign_keys
            .iter()
            .map(|foreign_key| self.context.foreign_key_call(table, foreign_key))
            .collect()
    }

    fn foreign_keys_in_sql(&self, table: &Table, foreign_keys: &[ForeignKey<'_>]) -> CodeBlock {
        foreign_keys
            .iter()
            .map(|foreign_key| {
                self.context
                    .foreign_key_sql(table, foreign_key.relationship)
            })
            .collect()
    }

    fn late_foreign_keys_migration(&self) -> Option<Migration> {
        let context = &self.context;
        let writer = &context.writer;
        let keys_by_table = self.order.late_foreign_keys_by_table(writer);
        if keys_by_table.is_empty() {
            return None;
        }
        let mut up: Vec<CodeBlock> = Vec::new();
        let mut down: Vec<CodeBlock> = Vec::new();
        for (table, foreign_keys) in keys_by_table {
            let (in_knex, in_sql): (Vec<ForeignKey<'_>>, Vec<ForeignKey<'_>>) =
                foreign_keys.into_iter().partition(|foreign_key| {
                    !context.is_table_name_changed(table)
                        && context.is_foreign_key_writable(table, foreign_key)
                });
            let table_name = typescript_text(&table.name);
            if !in_knex.is_empty() {
                let calls = self.foreign_key_calls(table, &in_knex);
                up.push(self.table_call("alterTable", table, &table_name, &calls));
                let drop_calls: Vec<String> = in_knex
                    .iter()
                    .map(|ForeignKey { relationship, .. }| {
                        format!(
                            "table.dropForeign({}, {})",
                            typescript_names(&column_names_of(
                                table,
                                &relationship.from.column_ids
                            )),
                            typescript_text(context.names.foreign_key(relationship))
                        )
                    })
                    .collect();
                down.push(self.table_call("alterTable", table, &table_name, &drop_calls));
            }
            up.push(self.foreign_keys_in_sql(table, &in_sql));
            let drop_statements: Vec<String> = in_sql
                .iter()
                .map(|ForeignKey { relationship, .. }| {
                    format!(
                        "ALTER TABLE {} DROP CONSTRAINT {}",
                        writer.table_name(table),
                        writer
                            .sql
                            .quote_name(context.names.foreign_key(relationship))
                    )
                })
                .collect();
            down.push(self.raw_statements(&drop_statements));
        }
        Some(Migration {
            name: "add_foreign_keys".to_owned(),
            comments: self.header_comments(),
            table_name: None,
            up,
            down,
        })
    }

    fn table_migration(&self, table: &'document Table) -> Migration {
        let MigrationContext {
            laravel, writer, ..
        } = &self.context;
        let mut comments = self.header_comments();
        comments.extend(self.changes.comments(table, writer));
        let is_created = !table.columns.is_empty() || laravel.takes_tables_without_columns;
        let (up, down) = if is_created {
            let foreign_keys = self.order.foreign_keys_of(table, writer);
            let up = match self.reason_for_sql(table, &foreign_keys) {
                Some(reason) => self.table_in_sql(table, reason, &foreign_keys),
                None => self.table_in_knex(table, &foreign_keys),
            };
            let drop = if self.context.is_table_name_changed(table) {
                let drop = format!("DROP TABLE {}", writer.table_name(table));
                self.context.raw_statement(&drop)
            } else {
                format!("{}.dropTable(this.tableName)", self.schema_builder(table))
            };
            (up, vec![drop])
        } else {
            let reason = format!(
                "// This table has no columns, which {} does not take, so nothing is created",
                self.document.dialect.display_name()
            );
            (
                vec![vec![reason]],
                vec!["// Nothing was created".to_owned()],
            )
        };
        Migration {
            name: format!("create_{}_table", table.name),
            comments,
            table_name: Some(table.name.clone()),
            up,
            down: vec![down],
        }
    }

    /// Why the whole table has to be written as SQL, or `None` when Knex makes it.
    fn reason_for_sql(
        &self,
        table: &Table,
        foreign_keys: &[ForeignKey<'_>],
    ) -> Option<&'static str> {
        let context = &self.context;
        let laravel = context.laravel;
        let key_name = primary_key_name(table).filter(|_| laravel.sql.names_primary_keys());
        let mut names = table
            .columns
            .iter()
            .map(|column| column.name.as_str())
            .chain(key_name);
        let is_name_changed = context.is_table_name_changed(table)
            || names.any(|name| context.knex.is_name_changed(name))
            || (laravel.sql.foreign_keys_in_table()
                && !foreign_keys
                    .iter()
                    .all(|foreign_key| context.is_foreign_key_writable(table, foreign_key)));
        if is_name_changed {
            return Some(
                "Knex reads a name of this table otherwise than it is, so it is written as SQL",
            );
        }
        if laravel.has_identity || laravel.counts_only_as_key {
            return None;
        }
        counts_outside_primary_key(table).then_some(
            "A counting column needs its key at once, which Knex adds later, so this table is written as SQL",
        )
    }

    fn table_in_sql(
        &self,
        table: &Table,
        reason: &str,
        foreign_keys: &[ForeignKey<'_>],
    ) -> Vec<CodeBlock> {
        let mut lines = vec![format!("// {reason}")];
        for statement in self.context.writer.table_statement_list(table) {
            if statement.is_comment {
                let comment = statement.text.trim_start_matches("--");
                let comment = comment.strip_prefix(' ').unwrap_or(comment);
                lines.extend(typescript_comment_lines(comment));
            } else {
                lines.push(self.context.raw_statement(&statement.text));
            }
        }
        let foreign_keys = if self.context.laravel.sql.foreign_keys_in_table() {
            Vec::new()
        } else {
            self.foreign_keys_in_sql(table, foreign_keys)
        };
        vec![lines, foreign_keys]
    }

    fn table_in_knex(
        &self,
        table: &'document Table,
        foreign_keys: &[ForeignKey<'document>],
    ) -> Vec<CodeBlock> {
        let context = &self.context;
        let sql = context.laravel.sql;
        let mut placed = self.placed_foreign_keys(table, foreign_keys);
        let mut lines = self.column_lines(table, &mut placed.in_table);
        lines.extend(self.check_lines(table));
        let mut indexes = KeyStatements::default();
        for index in &table.indexes {
            if index.kind != IndexKind::Primary {
                let statements = context.index_statements(table, index);
                indexes.in_table.extend(statements.in_table);
                indexes.after.extend(statements.after);
            }
        }
        lines.extend(indexes.in_table);
        lines.extend(self.foreign_key_calls(table, &placed.in_table));

        let mut create: CodeBlock = Vec::new();
        let mut statements: CodeBlock = Vec::new();
        if sql.comment_lines() && !table.comment.is_empty() {
            create.extend(typescript_comment_lines(&table.comment));
        } else if !table.comment.is_empty() && !(context.knex.is_table_comment_raw)(&table.comment)
        {
            lines.push(format!(
                "table.comment({})",
                typescript_text(&table.comment)
            ));
        }
        create.extend(self.table_call("createTable", table, "this.tableName", &lines));
        if is_primary_key_in_sql(table, context.laravel) {
            statements.push(context.raw_statement(&format!(
                "ALTER TABLE {} ADD {}",
                context.writer.table_name(table),
                context.writer.primary_key_clause(table)
            )));
        }
        statements.extend(indexes.after);
        statements.extend(self.comment_statements(table));
        let after_table = if placed.after_table.is_empty() {
            Vec::new()
        } else {
            let calls = self.foreign_key_calls(table, &placed.after_table);
            self.table_call("alterTable", table, "this.tableName", &calls)
        };
        vec![
            create,
            statements,
            after_table,
            self.foreign_keys_in_sql(table, &placed.in_sql),
        ]
    }

    /// The comments Knex would not write as they are, and those of indexes, which it has none for.
    fn comment_statements(&self, table: &Table) -> CodeBlock {
        let MigrationContext {
            knex,
            writer,
            names,
            ..
        } = &self.context;
        // The table with only the comments that are left.
        let mut described = table.clone();
        if !(knex.is_table_comment_raw)(&described.comment) {
            described.comment.clear();
        }
        for column in &mut described.columns {
            if !(knex.is_column_comment_raw)(&column.comment) {
                column.comment.clear();
            }
        }
        if writer.sql.comments_inline() {
            if described.comment.is_empty() {
                return Vec::new();
            }
            let table_name = writer.table_name(table);
            let options = writer.sql.table_options(&described);
            return vec![
                self.context
                    .raw_statement(&format!("ALTER TABLE {table_name}{options}")),
            ];
        }
        let described_keys: Vec<(&'static str, String, &str)> = table
            .indexes
            .iter()
            .filter(|index| index.kind != IndexKind::Primary && !writer.is_left_out(table, index))
            .map(|index| {
                let name = names.index(table, index).unwrap_or_default().to_owned();
                ("INDEX", name, index.comment.as_str())
            })
            .collect();
        let mut statements = writer.describe_statements(&described, &described_keys);
        statements.extend(writer.comment_on_statements(&described));
        self.raw_statements(&statements)
    }

    /// `table.check()` for the checks of the table and of its columns, which keep a column to its
    /// values too.
    fn check_lines(&self, table: &Table) -> Vec<String> {
        let MigrationContext { knex, writer, .. } = &self.context;
        let mut checks: Vec<(String, Option<&str>)> = Vec::new();
        for column in &table.columns {
            let own_checks = column.checks.iter();
            checks
                .extend(own_checks.map(|check| (check.expression.clone(), check.name.as_deref())));
            checks.extend(writer.values_checks(column).iter().map(|clause| {
                let expression = clause
                    .strip_prefix("CHECK (")
                    .and_then(|inside| inside.strip_suffix(')'))
                    .unwrap_or(clause);
                (expression.to_owned(), None)
            }));
        }
        let table_checks = table.checks.iter();
        checks.extend(table_checks.map(|check| (check.expression.clone(), check.name.as_deref())));
        checks
            .iter()
            .map(|(expression, name)| {
                let expression = typescript_text(&knex.embedded_sql(expression));
                // Knex writes the name as it is given, without quotes.
                let name = name
                    .filter(|name| !name.is_empty())
                    .map_or_else(String::new, |name| {
                        let quoted = knex.sent_sql(&writer.sql.quote_name(name));
                        format!(", undefined, {}", typescript_text(&quoted))
                    });
                format!("table.check({expression}{name})")
            })
            .collect()
    }

    fn placed_foreign_keys(
        &self,
        table: &Table,
        foreign_keys: &[ForeignKey<'document>],
    ) -> PlacedForeignKeys<'document> {
        let mut placed = PlacedForeignKeys::default();
        for foreign_key in foreign_keys {
            let place = if !self.context.is_foreign_key_writable(table, foreign_key) {
                &mut placed.in_sql
            } else if foreign_key.to.id == table.id
                && !self.is_key_there_at_once(table, &foreign_key.relationship.to.column_ids)
            {
                &mut placed.after_table
            } else {
                &mut placed.in_table
            };
            place.push(*foreign_key);
        }
        placed
    }

    /// Whether the key a table's foreign key to itself names is made with the table: Knex makes the
    /// primary key there, and the others after it.
    fn is_key_there_at_once(&self, table: &Table, to_column_ids: &[Id]) -> bool {
        let laravel = self.context.laravel;
        if laravel.sql.foreign_keys_in_table() {
            return true;
        }
        let as_set = |ids: &[Id]| -> HashSet<String> {
            ids.iter().map(|id| id.as_str().to_owned()).collect()
        };
        as_set(&primary_key_column_ids(table)) == as_set(to_column_ids)
            && !is_primary_key_in_sql(table, laravel)
    }

    fn knex_column(&self, table: &Table, column: &Column) -> KnexColumn {
        let MigrationContext {
            knex,
            laravel,
            writer,
            ..
        } = &self.context;
        let enum_type_name = writer.column_enum_type_name(table, column);
        let named_enum = writer.named_enum(column);
        let own_enum_name = format!("{}_{}", table.name, column.name);
        let (enum_schema_id, enum_name) = match named_enum {
            Some(named_enum) => (named_enum.schema_id.as_ref(), named_enum.name.as_str()),
            None => (table.schema_id.as_ref(), own_enum_name.as_str()),
        };
        let schema_name = writer.schema_name(enum_schema_id);
        let is_array = matches!(
            column.column_type,
            ColumnType::NamedEnum { array_dims, .. } | ColumnType::Named { array_dims, .. }
                if array_dims > 0
        );
        let is_native_enum = writer.sql.has_enum_types()
            && enum_type_name.is_some()
            && !is_array
            // Without a schema of its own Knex takes the table's for the type.
            && (schema_name.is_some() || writer.schema_name(table.schema_id.as_ref()).is_none())
            // Knex puts both names between quotes as they are.
            && ![Some(enum_name), schema_name]
                .into_iter()
                .flatten()
                .any(|name| name.contains(['"', '?']));
        let context = KnexColumnContext {
            knex,
            laravel,
            named_enum,
            enum_type_name: enum_type_name.as_deref(),
            native_enum: is_native_enum.then_some(NativeEnum {
                schema_name,
                name: enum_name,
            }),
        };
        knex_column(table, column, &context)
    }

    /// The name `primary()` has to be given: the key's own, or a shorter one when Knex's
    /// `<table>_pkey` is longer than the database takes.
    fn primary_key_name(&self, table: &Table) -> Option<String> {
        let sql = self.context.laravel.sql;
        if !sql.names_primary_keys() {
            return None;
        }
        primary_key_name(table).map(str::to_owned).or_else(|| {
            let implied = format!("{}_pkey", table.name);
            let shortened = shortened_name(&implied, sql.maximum_name_length());
            (shortened != implied && !sql.foreign_keys_in_table()).then_some(shortened)
        })
    }

    /// The lines of the columns, with the keys of one column on it, and the primary key of several.
    /// The foreign keys that stand on their column are taken out of `foreign_keys`.
    fn column_lines(
        &self,
        table: &Table,
        foreign_keys: &mut Vec<ForeignKey<'document>>,
    ) -> Vec<String> {
        let context = &self.context;
        let sql = context.laravel.sql;
        let mut primary_key = ordered_key_column_ids(table, sql);
        primary_key.retain(|id| table.columns.iter().any(|column| column.id == *id));
        let is_key_in_sql = is_primary_key_in_sql(table, context.laravel);
        let key_name = self
            .primary_key_name(table)
            .map(|name| typescript_text(&name))
            .map(|name| {
                if sql.foreign_keys_in_table() {
                    // On SQLite Knex takes the name as a text alone.
                    name
                } else {
                    format!("{{ constraintName: {name} }}")
                }
            });
        let mut has_key_line = primary_key.len() > 1 && !is_key_in_sql;
        let mut lines = Vec::new();
        let mut unique_lines = Vec::new();
        for column in &table.columns {
            if sql.comment_lines() && !column.comment.is_empty() {
                lines.extend(typescript_comment_lines(&column.comment));
            }
            let KnexColumn {
                mut call,
                is_increments,
            } = self.knex_column(table, column);
            if primary_key == [column.id.clone()] && !is_key_in_sql {
                if !is_increments {
                    call.push_str(&format!(
                        ".primary({})",
                        key_name.as_deref().unwrap_or_default()
                    ));
                } else if key_name.is_some() && !sql.foreign_keys_in_table() {
                    // `increments()` takes no name; a `primary()` of the table makes the key then.
                    has_key_line = true;
                }
            }
            let unique_columns = &context.names.unique_columns;
            let unique_name = unique_columns.get(&(table.id.as_str(), column.id.as_str()));
            if let Some(unique_name) = unique_name {
                let name = typescript_text(&unique_name.name);
                if context.knex.has_filtered_unique_keys
                    && !context.writer.is_unique_with_nulls(table, column)
                {
                    unique_lines.push(format!(
                        "table.unique({}, {{ indexName: {name}, useConstraint: true }})",
                        typescript_text(&column.name)
                    ));
                } else if unique_name.is_implied {
                    call.push_str(".unique()");
                } else {
                    call.push_str(&format!(".unique({{ indexName: {name} }})"));
                }
            }
            let own_key = foreign_keys.iter().position(|foreign_key| {
                foreign_key.relationship.from.column_ids == [column.id.clone()]
            });
            if let Some(position) = own_key {
                call.push_str(&context.references_calls(&foreign_keys.remove(position)));
            }
            lines.push(call);
        }
        if has_key_line {
            let names: Vec<String> = column_names_of(table, &primary_key)
                .into_iter()
                .map(typescript_text)
                .collect();
            let name = key_name.map_or_else(String::new, |name| format!(", {name}"));
            lines.push(format!("table.primary([{}]{name})", names.join(", ")));
        }
        lines.extend(unique_lines);
        lines
    }
}
