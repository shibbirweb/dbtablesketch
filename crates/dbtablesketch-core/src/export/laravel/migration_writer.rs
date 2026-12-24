//! The migrations of a diagram (EX-03; `laravel-exporter.ts`): one per table in the order of their
//! foreign keys, before them the schemas and the enum types of PostgreSQL, and after them the
//! foreign keys of cycles. The names Laravel would read as several, and what Blueprint cannot write, are
//! SQL as the SQL export writes it.

use std::collections::{HashMap, HashSet};

use super::column_types::LaravelDialect;
use super::columns::{
    ColumnForm, LaravelColumnContext, column_comment_lines, column_modifiers, column_statement,
    is_foreign_id_column, is_primary_key_in_sql, timestamps_statement,
};
use super::keys::{
    KeyNames, KeyStatements, MigrationContext, column_names_of, constrained_calls,
    foreign_key_call, foreign_key_sql, index_statements, is_foreign_key, is_foreign_key_writable,
    is_split_name, is_split_table, php_names, table_reference,
};
use super::migration_file::{
    Migration, PhpBlock, database_statement, has_placeholder, schema_call,
};
use super::php_text::{php_comment_lines, php_text};
use crate::export::primary_key::{
    ordered_key_column_ids, primary_key_column_ids, primary_key_name,
};
use crate::export::refused_by_database::{
    foreign_key_text, is_refused_enum, refused_action_texts, refused_counter_texts,
    refused_enum_text,
};
use crate::export::sql::{SqlWriter, many_to_many_text, on_one_line};
use crate::export::table_order::tables_by_dependency;
use crate::model::{Column, Diagram, Id, IndexKind, IndexPart, Relationship, Table};

/// A foreign key of the export with the table it names.
#[derive(Clone, Copy)]
struct ForeignKey<'document> {
    relationship: &'document Relationship,
    to: &'document Table,
}

/// The foreign keys of a table, by where its file writes them.
#[derive(Default)]
struct PlacedForeignKeys<'document> {
    /// On their column, by its id: `foreignId('user_id')->constrained('users')`.
    on_columns: HashMap<&'document str, ForeignKey<'document>>,
    in_table: Vec<ForeignKey<'document>>,
    /// To the table itself, once its keys are there.
    after_table: Vec<ForeignKey<'document>>,
    /// With names only SQL can write.
    in_sql: Vec<ForeignKey<'document>>,
}

pub(super) struct MigrationWriter<'document> {
    context: MigrationContext<'document>,
    document: &'document Diagram,
    whole_document: &'document Diagram,
    /// The tables of the whole diagram, for the foreign keys that leave the export.
    whole_tables: HashMap<&'document str, &'document Table>,
    tables: Vec<&'document Table>,
    late_foreign_keys: Vec<&'document Relationship>,
    late_foreign_key_ids: HashSet<&'document str>,
}

impl<'document> MigrationWriter<'document> {
    pub(super) fn new(
        document: &'document Diagram,
        whole_document: &'document Diagram,
        laravel: &'static LaravelDialect,
    ) -> Self {
        let writer = SqlWriter::new(document, laravel.sql);
        let names = KeyNames::new(document, &writer);
        let order = tables_by_dependency(document);
        // Where foreign keys stand in the table, they may name one that comes later.
        let late_foreign_keys = if laravel.sql.foreign_keys_in_table() {
            Vec::new()
        } else {
            order.late_foreign_keys
        };
        Self {
            context: MigrationContext {
                laravel,
                writer,
                names,
            },
            document,
            whole_document,
            whole_tables: whole_document
                .schema
                .tables
                .iter()
                .map(|table| (table.id.as_str(), table))
                .collect(),
            tables: order.tables,
            late_foreign_key_ids: late_foreign_keys
                .iter()
                .map(|relationship| relationship.id.as_str())
                .collect(),
            late_foreign_keys,
        }
    }

    pub(super) fn migrations(&self) -> Vec<Migration> {
        let mut migrations = Vec::with_capacity(self.tables.len() + 2);
        migrations.extend(self.schemas_and_types());
        migrations.extend(self.tables.iter().map(|table| self.table_migration(table)));
        migrations.extend(self.late_foreign_keys_migration());
        migrations
    }

    fn header_comments(&self) -> Vec<String> {
        vec![
            self.document.name.clone(),
            format!(
                "Laravel migration for {}, exported from DBTableSketch",
                self.document.dialect.display_name()
            ),
        ]
    }

    fn schemas_and_types(&self) -> Option<Migration> {
        let writer = &self.context.writer;
        let in_php = |statements: Vec<String>| -> PhpBlock {
            statements
                .iter()
                .map(|statement| database_statement(statement))
                .collect()
        };
        let schemas = &self.document.schema.schemas;
        let schema_statements = self.context.laravel.schema_statements;
        let schemas = in_php(schemas.iter().flat_map(schema_statements).collect());
        let types = in_php(writer.enum_type_statements());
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
            up: vec![schemas, types],
            down: vec![in_php(writer.drop_type_statements()), schemas_stay],
        })
    }

    fn late_foreign_keys_migration(&self) -> Option<Migration> {
        let writer = &self.context.writer;
        // The late keys of each table, in the order of its first one.
        let mut keys_by_table: Vec<(&Table, Vec<ForeignKey<'_>>)> = Vec::new();
        let mut place_of_table: HashMap<&str, usize> = HashMap::new();
        for relationship in &self.late_foreign_keys {
            let from = writer.tables.get(relationship.from.table_id.as_str());
            let to = writer.tables.get(relationship.to.table_id.as_str());
            let (Some(from), Some(to)) = (from, to) else {
                continue;
            };
            let place = *place_of_table.entry(from.id.as_str()).or_insert_with(|| {
                keys_by_table.push((from, Vec::new()));
                keys_by_table.len() - 1
            });
            keys_by_table[place].1.push(ForeignKey { relationship, to });
        }
        if keys_by_table.is_empty() {
            return None;
        }
        let mut up: Vec<PhpBlock> = Vec::new();
        let mut down: Vec<PhpBlock> = Vec::new();
        for (table, foreign_keys) in keys_by_table {
            let (in_blueprint, in_sql): (Vec<ForeignKey<'_>>, Vec<ForeignKey<'_>>) =
                foreign_keys.into_iter().partition(|foreign_key| {
                    !self.is_split_source(table, foreign_key.relationship)
                        && self.is_writable(foreign_key)
                });
            let name_of = |foreign_key: &ForeignKey<'_>| {
                self.context.names.foreign_key(foreign_key.relationship)
            };
            if !in_blueprint.is_empty() {
                up.push(self.foreign_keys_block(table, &in_blueprint));
                let drop_calls: Vec<String> = in_blueprint
                    .iter()
                    .map(|foreign_key| {
                        format!("$table->dropForeign({});", php_text(name_of(foreign_key)))
                    })
                    .collect();
                down.push(schema_call(
                    "table",
                    &table_reference(table, writer),
                    &drop_calls,
                ));
            }
            up.push(self.foreign_keys_in_sql(table, &in_sql));
            down.push(
                in_sql
                    .iter()
                    .map(|foreign_key| {
                        database_statement(&format!(
                            "ALTER TABLE {} DROP CONSTRAINT {}",
                            writer.table_name(table),
                            writer.sql.quote_name(name_of(foreign_key))
                        ))
                    })
                    .collect(),
            );
        }
        Some(Migration {
            name: "add_foreign_keys".to_owned(),
            comments: self.header_comments(),
            up,
            down,
        })
    }

    fn is_writable(&self, foreign_key: &ForeignKey<'_>) -> bool {
        is_foreign_key_writable(foreign_key.relationship, foreign_key.to, &self.context)
    }

    fn is_split_source(&self, table: &Table, relationship: &Relationship) -> bool {
        is_split_table(table, &self.context.writer)
            || column_names_of(table, &relationship.from.column_ids)
                .into_iter()
                .any(is_split_name)
    }

    fn foreign_keys_block(&self, table: &Table, foreign_keys: &[ForeignKey<'_>]) -> PhpBlock {
        let calls: Vec<String> = foreign_keys
            .iter()
            .map(|ForeignKey { relationship, to }| {
                foreign_key_call(relationship, table, to, &self.context)
            })
            .collect();
        schema_call(
            "table",
            &table_reference(table, &self.context.writer),
            &calls,
        )
    }

    fn foreign_keys_in_sql(&self, table: &Table, foreign_keys: &[ForeignKey<'_>]) -> PhpBlock {
        foreign_keys
            .iter()
            .map(|foreign_key| foreign_key_sql(foreign_key.relationship, table, &self.context))
            .collect()
    }

    fn table_migration(&self, table: &'document Table) -> Migration {
        let writer = &self.context.writer;
        let foreign_keys: Vec<ForeignKey<'document>> = self
            .document
            .schema
            .relationships
            .iter()
            .filter(|relationship| {
                relationship.from.table_id == table.id
                    && is_foreign_key(relationship)
                    && !self.late_foreign_key_ids.contains(relationship.id.as_str())
            })
            .filter_map(|relationship| {
                let to = *writer.tables.get(relationship.to.table_id.as_str())?;
                Some(ForeignKey { relationship, to })
            })
            .collect();
        let reference = table_reference(table, writer);
        let is_drop_in_sql = is_split_table(table, writer)
            || (self.context.laravel.drops_by_name_in_text && reference.contains('\''));
        let drop = if is_drop_in_sql {
            database_statement(&format!(
                "DROP TABLE IF EXISTS {}",
                writer.table_name(table)
            ))
        } else {
            format!("Schema::dropIfExists({});", php_text(&reference))
        };
        let mut comments = self.header_comments();
        comments.extend(self.enum_comments(table));
        comments.extend(self.counter_comments(table));
        comments.extend(self.relationship_comments(table));
        Migration {
            name: format!("create_{}_table", table.name),
            comments,
            up: self.table_blocks(table, &foreign_keys),
            down: vec![vec![drop]],
        }
    }

    fn table_blocks(
        &self,
        table: &'document Table,
        foreign_keys: &[ForeignKey<'document>],
    ) -> Vec<PhpBlock> {
        if table.columns.is_empty() && !self.context.laravel.takes_tables_without_columns {
            return vec![vec![format!(
                "// This table has no columns, which {} does not take, so nothing is created",
                self.document.dialect.display_name()
            )]];
        }
        match self.reason_for_sql(table, foreign_keys) {
            Some(reason) => self.table_in_sql(table, reason, foreign_keys),
            None => self.table_in_blueprint(table, foreign_keys),
        }
    }

    /// The columns whose enum the database refuses, which are texts.
    fn enum_comments(&self, table: &Table) -> Vec<String> {
        let enums = &self.whole_document.schema.enums;
        let Some(whole_table) = self.whole_tables.get(table.id.as_str()) else {
            return Vec::new();
        };
        whole_table
            .columns
            .iter()
            .filter(|column| is_refused_enum(column, enums, self.context.laravel.sql))
            .map(|column| on_one_line(&refused_enum_text(column, self.document.dialect)))
            .collect()
    }

    /// The columns the database does not let count as well.
    fn counter_comments(&self, table: &Table) -> Vec<String> {
        let whole_table = self.whole_tables.get(table.id.as_str());
        whole_table.map_or_else(Vec::new, |whole_table| {
            let sql = self.context.laravel.sql;
            refused_counter_texts(whole_table, self.document.dialect, sql)
                .iter()
                .map(|text| on_one_line(text))
                .collect()
        })
    }

    /// What the table's file says of its relationships otherwise than the diagram, and why.
    fn relationship_comments(&self, table: &Table) -> Vec<String> {
        let mut comments = Vec::new();
        for relationship in &self.whole_document.schema.relationships {
            if relationship.from.table_id != table.id {
                continue;
            }
            let Some(to) = self.whole_tables.get(relationship.to.table_id.as_str()) else {
                continue;
            };
            let is_exported = self.context.writer.tables.contains_key(to.id.as_str());
            if !is_foreign_key(relationship) {
                if is_exported {
                    comments.push(on_one_line(&many_to_many_text(table, to)));
                }
                continue;
            }
            if !is_exported {
                comments.push(on_one_line(&format!(
                    "{} is left out, since {} is not in this export",
                    foreign_key_text(relationship, table, to),
                    to.name
                )));
                continue;
            }
            let dialect = self.document.dialect;
            let sql = self.context.laravel.sql;
            let texts = refused_action_texts(relationship, table, to, dialect, sql);
            comments.extend(texts.iter().map(|text| on_one_line(text)));
        }
        comments
    }

    /// Why the whole table has to be written as SQL, or `None` when Blueprint makes it.
    fn reason_for_sql(
        &self,
        table: &Table,
        foreign_keys: &[ForeignKey<'_>],
    ) -> Option<&'static str> {
        let laravel = self.context.laravel;
        let is_split = is_split_table(table, &self.context.writer)
            || table
                .columns
                .iter()
                .any(|column| is_split_name(&column.name))
            || (laravel.sql.foreign_keys_in_table()
                && !foreign_keys
                    .iter()
                    .all(|foreign_key| self.is_writable(foreign_key)));
        if is_split {
            return Some(
                "Laravel splits names at \".\", \"->\" and \" as \", so this table is written as SQL",
            );
        }
        if self.has_placeholder_in_table(table) {
            return Some(
                "PDO takes a \"?\" for a value to fill in, so this table is written as SQL",
            );
        }
        if laravel.has_identity || laravel.counts_only_as_key {
            return None;
        }
        let primary_key = primary_key_column_ids(table);
        let starts_index = |column: &Column| {
            table.indexes.iter().any(|index| {
                matches!(
                    index.parts.first(),
                    Some(IndexPart::Column { column_id, .. }) if *column_id == column.id
                )
            })
        };
        let is_counting_outside_key = table.columns.iter().any(|column| {
            column.auto_increment
                && match primary_key.first() {
                    Some(first_column_id) => *first_column_id != column.id,
                    None => column.unique || starts_index(column),
                }
        });
        is_counting_outside_key.then_some(
            "A counting column needs its key at once, which Laravel adds later, so this table is written as SQL",
        )
    }

    /// Whether Blueprint would send a `?` in a column's default, or in a check that has to stand
    /// there.
    fn has_placeholder_in_table(&self, table: &Table) -> bool {
        let sql = self.context.laravel.sql;
        let has_one_in_default = |column: &Column| {
            column
                .default
                .as_ref()
                .is_some_and(|value| has_placeholder(&sql.default_value(value)))
        };
        let column_checks = table.columns.iter().flat_map(|column| &column.checks);
        table.columns.iter().any(has_one_in_default)
            || (sql.foreign_keys_in_table()
                && column_checks
                    .chain(&table.checks)
                    .any(|check| has_placeholder(&check.expression)))
    }

    fn table_in_sql(
        &self,
        table: &Table,
        reason: &str,
        foreign_keys: &[ForeignKey<'_>],
    ) -> Vec<PhpBlock> {
        let mut lines = vec![format!("// {reason}")];
        for statement in self.context.writer.table_statement_list(table) {
            if statement.is_comment {
                let comment = statement.text.trim_start_matches("--");
                let comment = comment.strip_prefix(' ').unwrap_or(comment);
                lines.extend(php_comment_lines(comment));
            } else {
                lines.push(database_statement(&statement.text));
            }
        }
        let foreign_keys = if self.context.laravel.sql.foreign_keys_in_table() {
            Vec::new()
        } else {
            self.foreign_keys_in_sql(table, foreign_keys)
        };
        vec![lines, foreign_keys]
    }

    fn table_in_blueprint(
        &self,
        table: &'document Table,
        foreign_keys: &[ForeignKey<'document>],
    ) -> Vec<PhpBlock> {
        let MigrationContext {
            laravel, writer, ..
        } = &self.context;
        let sql = laravel.sql;
        let checks = self.column_checks(table);
        let placed = self.placed_foreign_keys(table, foreign_keys, &checks);
        let mut lines = self.column_lines(table, &placed.on_columns, &checks);
        let primary_key = primary_key_column_ids(table);
        let is_key_on_column = matches!(
            primary_key.as_slice(),
            [only] if table.columns.iter().any(|column| column.id == *only)
        );
        let is_key_in_sql = is_primary_key_in_sql(table, laravel);
        if !primary_key.is_empty() && !is_key_on_column && !is_key_in_sql {
            let column_ids = ordered_key_column_ids(table, sql);
            let names = php_names(&column_names_of(table, &column_ids));
            let name = match self.primary_key_name_argument(table) {
                Some(name) => format!(", {name}"),
                None => String::new(),
            };
            lines.push(format!("$table->primary({names}{name});"));
        }
        let mut indexes = KeyStatements::default();
        for index in &table.indexes {
            if index.kind != IndexKind::Primary {
                let statements = index_statements(table, index, &self.context);
                indexes.in_table.extend(statements.in_table);
                indexes.after.extend(statements.after);
            }
        }
        lines.extend(indexes.in_table);
        lines.extend(placed.in_table.iter().map(|foreign_key| {
            foreign_key_call(
                foreign_key.relationship,
                table,
                foreign_key.to,
                &self.context,
            )
        }));
        let table_name = writer.table_name(table);
        let mut statements: PhpBlock = Vec::new();
        let mut create: PhpBlock = Vec::new();
        if !table.comment.is_empty() {
            if sql.comment_lines() {
                create.extend(php_comment_lines(&table.comment));
            } else if sql.has_descriptions() {
                // A statement of its own, with those of the columns.
            } else if (laravel.is_default_text_raw)(&table.comment) {
                let options = sql.table_options(table);
                statements.push(database_statement(&format!(
                    "ALTER TABLE {table_name}{options}"
                )));
            } else {
                lines.push(format!("$table->comment({});", php_text(&table.comment)));
            }
        }
        create.extend(schema_call(
            "create",
            &table_reference(table, writer),
            &lines,
        ));
        statements.extend(self.primary_key_rename(table, &primary_key));
        if is_key_in_sql {
            statements.push(database_statement(&format!(
                "ALTER TABLE {table_name} ADD {}",
                writer.primary_key_clause(table)
            )));
        }
        statements.extend(self.unique_statements(table));
        if !sql.foreign_keys_in_table() {
            let column_checks = table
                .columns
                .iter()
                .flat_map(|column| self.own_checks(column));
            let table_checks = table.checks.iter().map(|check| writer.check_clause(check));
            statements.extend(column_checks.chain(table_checks).map(|clause| {
                database_statement(&format!("ALTER TABLE {table_name} ADD {clause}"))
            }));
        }
        statements.extend(indexes.after);
        statements.extend(self.comment_statements(table));
        let after_table = if placed.after_table.is_empty() {
            Vec::new()
        } else {
            self.foreign_keys_block(table, &placed.after_table)
        };
        vec![
            create,
            statements,
            after_table,
            self.foreign_keys_in_sql(table, &placed.in_sql),
        ]
    }

    /// The indexes of the unique columns whose nulls a unique key would refuse (SQL Server).
    fn unique_statements(&self, table: &Table) -> PhpBlock {
        let MigrationContext { writer, names, .. } = &self.context;
        table
            .columns
            .iter()
            .filter(|column| writer.is_unique_with_nulls(table, column))
            .filter_map(|column| {
                let key_name = names
                    .unique_columns
                    .get(&(table.id.as_str(), column.id.as_str()))?;
                let statement = writer.unique_column_index_statement(table, column, &key_name.name);
                Some(database_statement(&statement))
            })
            .collect()
    }

    /// The comments, where Laravel writes none (SQL Server); it makes an index of each unique key.
    fn comment_statements(&self, table: &Table) -> PhpBlock {
        let MigrationContext { writer, names, .. } = &self.context;
        let described_keys: Vec<(&'static str, String, &str)> = table
            .indexes
            .iter()
            .filter(|index| index.kind != IndexKind::Primary && !writer.is_left_out(table, index))
            .map(|index| {
                let name = names.index(table, index).unwrap_or_default().to_owned();
                ("INDEX", name, index.comment.as_str())
            })
            .collect();
        writer
            .describe_statements(table, &described_keys)
            .iter()
            .map(|statement| database_statement(statement))
            .collect()
    }

    /// The check clauses of a column: its own, and the one that keeps it to its values.
    fn own_checks(&self, column: &Column) -> Vec<String> {
        let writer = &self.context.writer;
        let mut clauses: Vec<String> = column
            .checks
            .iter()
            .map(|check| writer.check_clause(check))
            .collect();
        clauses.extend(writer.values_checks(column));
        clauses
    }

    /// The check clauses each column has to hold where a table takes none later (SQLite), in the
    /// columns' order: its own, and on the last column the table's.
    fn column_checks(&self, table: &Table) -> Vec<Vec<String>> {
        if !self.context.laravel.sql.foreign_keys_in_table() {
            return vec![Vec::new(); table.columns.len()];
        }
        let mut checks: Vec<Vec<String>> = table
            .columns
            .iter()
            .map(|column| self.own_checks(column))
            .collect();
        if let Some(last_checks) = checks.last_mut() {
            let writer = &self.context.writer;
            last_checks.extend(table.checks.iter().map(|check| writer.check_clause(check)));
        }
        checks
    }

    fn placed_foreign_keys(
        &self,
        table: &'document Table,
        foreign_keys: &[ForeignKey<'document>],
        checks: &[Vec<String>],
    ) -> PlacedForeignKeys<'document> {
        let mut placed = PlacedForeignKeys::default();
        for foreign_key in foreign_keys {
            let ForeignKey { relationship, to } = *foreign_key;
            if !self.is_writable(foreign_key) {
                placed.in_sql.push(*foreign_key);
                continue;
            }
            if to.id == table.id && !self.is_key_there_at_once(table, &relationship.to.column_ids) {
                placed.after_table.push(*foreign_key);
                continue;
            }
            let foreign_id = match relationship.from.column_ids.as_slice() {
                [only] => table.columns.iter().position(|column| column.id == *only),
                _ => None,
            }
            .filter(|position| {
                column_names_of(to, &relationship.to.column_ids) == ["id"]
                    && is_foreign_id_column(&table.columns[*position], self.context.laravel)
                    && checks[*position].is_empty()
            })
            .map(|position| table.columns[position].id.as_str())
            .filter(|column_id| !placed.on_columns.contains_key(column_id));
            match foreign_id {
                Some(column_id) => {
                    placed.on_columns.insert(column_id, *foreign_key);
                }
                None => placed.in_table.push(*foreign_key),
            }
        }
        placed
    }

    /// Whether the key a table's foreign key to itself names is made with the table. Laravel adds
    /// the others after the foreign keys, except where all of them stand in the table.
    fn is_key_there_at_once(&self, table: &Table, to_column_ids: &[Id]) -> bool {
        if self.context.laravel.sql.foreign_keys_in_table() {
            return true;
        }
        let primary_key = primary_key_column_ids(table);
        let [key_column_id] = primary_key.as_slice() else {
            return false;
        };
        to_column_ids == [key_column_id.clone()]
            && table
                .columns
                .iter()
                .find(|column| column.id == *key_column_id)
                .is_some_and(|column| self.is_made_key(table, column, &[]))
    }

    /// Whether Laravel makes the column the primary key by its type alone.
    fn is_made_key(&self, table: &Table, column: &Column, checks: &[String]) -> bool {
        let enum_type_name = self.context.writer.column_enum_type_name(table, column);
        let context = self.column_context(column, enum_type_name.as_deref(), checks, "");
        column_statement(table, column, &context).is_primary_key
    }

    fn column_context<'column>(
        &'column self,
        column: &Column,
        enum_type_name: Option<&'column str>,
        checks: &'column [String],
        key_modifiers: &'column str,
    ) -> LaravelColumnContext<'column> {
        LaravelColumnContext {
            laravel: self.context.laravel,
            named_enum: self.context.writer.named_enum(column),
            enum_type_name,
            checks,
            key_modifiers,
        }
    }

    /// The lines of the columns, with the keys of one column on it.
    fn column_lines(
        &self,
        table: &Table,
        foreign_ids: &HashMap<&str, ForeignKey<'_>>,
        checks: &[Vec<String>],
    ) -> Vec<String> {
        let laravel = self.context.laravel;
        let primary_key = primary_key_column_ids(table);
        // `timestamps()` cannot hold the checks of the second of its columns.
        let timestamps = timestamps_statement(table, laravel)
            .filter(|timestamps| checks[timestamps.first_position + 1].is_empty());
        let mut lines = Vec::new();
        for (position, column) in table.columns.iter().enumerate() {
            if let Some(timestamps) = &timestamps {
                if position == timestamps.first_position {
                    lines.push(timestamps.statement.clone());
                    continue;
                }
                if position == timestamps.first_position + 1 {
                    continue;
                }
            }
            let column_checks = &checks[position];
            let is_whole_key = matches!(primary_key.as_slice(), [only] if *only == column.id);
            let key_modifiers = if is_whole_key && !self.is_made_key(table, column, column_checks) {
                self.primary_modifier(table)
            } else {
                self.unique_modifier(table, column)
            };
            let enum_type_name = self.context.writer.column_enum_type_name(table, column);
            let context = self.column_context(
                column,
                enum_type_name.as_deref(),
                column_checks,
                &key_modifiers,
            );
            if let Some(ForeignKey { relationship, to }) = foreign_ids.get(column.id.as_str()) {
                lines.extend(column_comment_lines(column, laravel));
                lines.push(format!(
                    "$table->foreignId({}){}{key_modifiers}{};",
                    php_text(&column.name),
                    column_modifiers(table, column, &context, ColumnForm::default()),
                    constrained_calls(relationship, to, &self.context)
                ));
            } else {
                lines.extend(column_statement(table, column, &context).lines);
            }
        }
        lines
    }

    fn primary_modifier(&self, table: &Table) -> String {
        if is_primary_key_in_sql(table, self.context.laravel) {
            return String::new();
        }
        let name = self.primary_key_name_argument(table).unwrap_or_default();
        format!("->primary({name})")
    }

    /// The key's name for `primary()`, `None` when Laravel makes the same one or writes none.
    fn primary_key_name_argument(&self, table: &Table) -> Option<String> {
        self.context
            .names
            .primary_keys
            .get(table.id.as_str())
            .filter(|key_name| self.context.laravel.names_primary_keys && !key_name.is_implied)
            .map(|key_name| php_text(&key_name.name))
    }

    fn unique_modifier(&self, table: &Table, column: &Column) -> String {
        if self.context.writer.is_unique_with_nulls(table, column) {
            return String::new();
        }
        let unique_columns = &self.context.names.unique_columns;
        match unique_columns.get(&(table.id.as_str(), column.id.as_str())) {
            None => String::new(),
            Some(key_name) if key_name.is_implied => "->unique()".to_owned(),
            Some(key_name) => format!("->unique({})", php_text(&key_name.name)),
        }
    }

    /// The primary key's own name, which Laravel's `primary()` does not write: the database's name
    /// for it is changed, where it can be (PostgreSQL).
    fn primary_key_rename(&self, table: &Table, primary_key: &[Id]) -> Option<String> {
        let writer = &self.context.writer;
        let sql = writer.sql;
        let name = primary_key_name(table)?;
        let database_name = postgresql_key_name(&table.name);
        let is_renamed = sql.names_primary_keys()
            && !self.context.laravel.names_primary_keys
            && !sql.foreign_keys_in_table()
            && !primary_key.is_empty()
            && name != database_name;
        is_renamed.then(|| {
            database_statement(&format!(
                "ALTER TABLE {} RENAME CONSTRAINT {} TO {}",
                writer.table_name(table),
                sql.quote_name(&database_name),
                sql.quote_name(name)
            ))
        })
    }
}

/// PostgreSQL's name for a primary key: the table's, cut to leave place in 63 bytes, and `_pkey`.
fn postgresql_key_name(table_name: &str) -> String {
    const SUFFIX: &str = "_pkey";
    let end = table_name.floor_char_boundary(63 - SUFFIX.len());
    format!("{}{SUFFIX}", &table_name[..end])
}
