//! A table's columns as calls of a Knex `createTable` (EX-05.3): the method of the type with its
//! modifiers, or `specificType` with the type as the dialect's SQL writes it. Keys and indexes are
//! not here, since they have names and may be of several columns.

use super::knex_dialects::KnexDialect;
use super::typescript_text::{typescript_list, typescript_text};
use crate::export::laravel::column_types::{LaravelDialect, MethodArguments};
use crate::export::laravel::columns::{
    LaravelColumnContext, ResolvedType, is_primary_key_in_sql, sql_context,
};
use crate::export::primary_key::primary_key_column_ids;
use crate::file_format::javascript_number_text;
use crate::model::{Column, ColumnDefault, Enum, Table};

/// An enum type of the database, by its names without quotes.
#[derive(Debug, Clone, Copy)]
pub struct NativeEnum<'context> {
    /// Its schema, `None` for the default one.
    pub schema_name: Option<&'context str>,
    /// Its own name.
    pub name: &'context str,
}

/// What a column's call needs beyond the column and its table.
#[derive(Clone, Copy)]
pub struct KnexColumnContext<'context> {
    /// What Knex does in the diagram's dialect.
    pub knex: &'static KnexDialect,
    /// What the dialect keeps of a type.
    pub laravel: &'static LaravelDialect,
    /// The enum a column uses, when its type is a named enum.
    pub named_enum: Option<&'context Enum>,
    /// The name of the column's enum type as SQL writes it, where enums are types (PostgreSQL).
    pub enum_type_name: Option<&'context str>,
    /// The same type for `enu()`, `None` when only `specificType` can name it.
    pub native_enum: Option<NativeEnum<'context>>,
}

/// A column as a migration writes it, without its keys.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KnexColumn {
    /// `table.string('name', 255).notNullable()`.
    pub call: String,
    /// Knex makes the column the primary key, unless the table has a `primary()` of its own.
    pub is_increments: bool,
}

/// `table.method('name', arguments)`.
fn method_call(method: &str, column: &Column, arguments: &[String]) -> String {
    let mut written = vec![typescript_text(&column.name)];
    written.extend_from_slice(arguments);
    format!("table.{method}({})", written.join(", "))
}

/// `this.raw('...')`.
pub(super) fn raw_call(sql: &str) -> String {
    format!("this.raw({})", typescript_text(sql))
}

/// `enu()` for a type that a migration before this one makes.
fn native_enum_call(column: &Column, native_enum: &NativeEnum<'_>) -> String {
    let schema = native_enum
        .schema_name
        .map_or_else(String::new, |schema_name| {
            format!(", schemaName: {}", typescript_text(schema_name))
        });
    let options = format!(
        "{{ useNative: true, existingType: true, enumName: {}{schema} }}",
        typescript_text(native_enum.name)
    );
    method_call("enu", column, &["null".to_owned(), options])
}

struct ColumnWriter<'column> {
    table: &'column Table,
    column: &'column Column,
    context: &'column KnexColumnContext<'column>,
    laravel_context: LaravelColumnContext<'column>,
    resolved: ResolvedType<'column>,
    primary_key: Vec<String>,
}

impl ColumnWriter<'_> {
    fn is_whole_key(&self) -> bool {
        matches!(self.primary_key.as_slice(), [only] if *only == self.column.id.as_str())
    }

    /// What follows the type of a counting column in the dialect's SQL, `None` for a type that does
    /// not count.
    fn counter(&self) -> Option<String> {
        let laravel = self.context.laravel;
        let is_integer = self
            .resolved
            .method
            .is_some_and(|method| method.increments.is_some());
        // SQL Server says itself which types count; a decimal does too.
        if !self.column.auto_increment || !(is_integer || laravel.names_primary_keys) {
            return None;
        }
        laravel.sql.auto_increment(self.column)
    }

    /// `increments` or `bigIncrements`, when it makes the counting key the column is.
    fn increments_method(&self) -> Option<&'static str> {
        let KnexColumnContext { knex, laravel, .. } = self.context;
        if !self.is_whole_key() {
            return None;
        }
        if laravel.counts_only_as_key {
            let is_counting =
                self.column.auto_increment && laravel.sql.key_in_column(self.column).is_some();
            return is_counting.then_some("increments");
        }
        let method = knex.method_of(&self.resolved.type_name)?;
        let is_serial = method.method.is_none();
        let is_made_alike = (self.resolved.is_unsigned || !laravel.has_unsigned)
            && self.column.identity.as_ref().is_none_or(|identity| {
                // Knex counts from 1 and goes on by 1.
                [identity.seed, identity.increment] == [1.0, 1.0]
            })
            && !is_primary_key_in_sql(self.table, laravel);
        method
            .increments
            .filter(|_| is_made_alike && (is_serial || self.counter().is_some()))
    }

    /// The call of the type's own method, `None` when Knex has none that makes it.
    fn type_call(&self) -> Option<String> {
        let KnexColumnContext {
            knex, native_enum, ..
        } = self.context;
        if let Some(native_enum) = native_enum {
            return Some(native_enum_call(self.column, native_enum));
        }
        if self.resolved.is_boolean() {
            return Some(method_call("boolean", self.column, &[]));
        }
        let kept = self.resolved.kept.as_ref()?;
        let method = knex.method_of(&self.resolved.type_name)?;
        let name = method.method?;
        if name == "text" && knex.drops_text_defaults && self.column.default.is_some() {
            return None;
        }
        let mut arguments = method.arguments.written(kept)?;
        if matches!(method.arguments, MethodArguments::Values) {
            // Knex puts the values into the SQL as they are, as Laravel does.
            arguments = vec![typescript_list(kept.values.as_ref()?)];
        }
        if let Some(options) = method.precision_options {
            let precision = arguments
                .first()
                .map(|digits| format!("precision: {digits}"));
            let written: Vec<String> = Some(options.to_owned())
                .filter(|options| !options.is_empty())
                .into_iter()
                .chain(precision)
                .collect();
            arguments = if written.is_empty() {
                Vec::new()
            } else {
                vec![format!("{{ {} }}", written.join(", "))]
            };
        }
        let unsigned = if self.resolved.is_unsigned {
            ".unsigned()"
        } else {
            ""
        };
        let call = method_call(name, self.column, &arguments);
        Some(format!("{call}{unsigned}"))
    }

    /// `specificType()` with the type as SQL writes it, and what follows it when it counts.
    fn specific_type_call(&self, counter: Option<&str>) -> String {
        let KnexColumnContext { knex, laravel, .. } = self.context;
        let written_column = Column {
            unsigned: self.resolved.is_unsigned,
            ..self.column.clone()
        };
        let mut sql_type = laravel
            .sql
            .column_type(&written_column, &sql_context(&self.laravel_context));
        if let Some(counter) = counter {
            sql_type.push(' ');
            sql_type.push_str(counter);
        }
        let sql_type = typescript_text(&knex.sent_sql(&sql_type));
        method_call("specificType", self.column, &[sql_type])
    }

    /// The default, given whether the column is made by `boolean()`, which reads every value as true
    /// or false.
    fn default_call(&self, value: &ColumnDefault, is_boolean_call: bool) -> String {
        let KnexColumnContext { knex, laravel, .. } = self.context;
        let type_name = &self.resolved.type_name;
        let by_value = match value {
            ColumnDefault::Null => return String::new(),
            ColumnDefault::Boolean { value } => is_boolean_call.then(|| value.to_string()),
            ColumnDefault::String { value } => (!is_boolean_call
                && !(knex.is_default_text_raw)(value))
            .then(|| typescript_text(value)),
            ColumnDefault::Number { value } => (!is_boolean_call
                && !(laravel.is_default_number_raw)(type_name))
            .then(|| javascript_number_text(*value)),
            ColumnDefault::Expression { .. } => None,
        };
        let written = by_value
            .unwrap_or_else(|| raw_call(&knex.embedded_sql(&laravel.sql.default_value(value))));
        format!(".defaultTo({written})")
    }

    fn comment_call(&self) -> String {
        let KnexColumnContext { knex, laravel, .. } = self.context;
        let comment = &self.column.comment;
        if comment.is_empty()
            || laravel.sql.comment_lines()
            || (knex.is_column_comment_raw)(comment)
        {
            return String::new();
        }
        let written = if knex.escapes_column_comments && comment.contains('\\') {
            // Knex escapes a quote only when no `\` stands before it.
            typescript_text(&comment.replace('\\', "\\\\").replace('\'', "\\'"))
        } else {
            typescript_text(comment)
        };
        format!(".comment({written})")
    }

    fn column(&self) -> KnexColumn {
        let comment = self.comment_call();
        if let Some(method) = self.increments_method() {
            let call = method_call(method, self.column, &[]);
            return KnexColumn {
                call: format!("{call}{comment}"),
                is_increments: true,
            };
        }
        let counter = self.counter();
        let type_call = if counter.is_some() {
            None
        } else {
            self.type_call()
        };
        let is_boolean_call = type_call
            .as_ref()
            .is_some_and(|call| call.starts_with("table.boolean("));
        let start = type_call.unwrap_or_else(|| self.specific_type_call(counter.as_deref()));
        let is_required = !self.column.nullable
            || counter.is_some()
            || self
                .primary_key
                .iter()
                .any(|id| *id == self.column.id.as_str());
        let null = if is_required {
            ".notNullable()"
        } else {
            ".nullable()"
        };
        // A counting column takes its values from the counter, not from a default.
        let default = self
            .column
            .default
            .as_ref()
            .filter(|_| counter.is_none())
            .map_or_else(String::new, |value| {
                self.default_call(value, is_boolean_call)
            });
        KnexColumn {
            call: format!("{start}{null}{default}{comment}"),
            is_increments: false,
        }
    }
}

/// The column's call with its modifiers.
pub fn knex_column(table: &Table, column: &Column, context: &KnexColumnContext<'_>) -> KnexColumn {
    let laravel_context = LaravelColumnContext {
        laravel: context.laravel,
        named_enum: context.named_enum,
        enum_type_name: context.enum_type_name,
        checks: &[],
        key_modifiers: "",
    };
    ColumnWriter {
        table,
        column,
        context,
        resolved: ResolvedType::of(column, &laravel_context),
        laravel_context,
        primary_key: primary_key_column_ids(table)
            .iter()
            .map(|id| id.as_str().to_owned())
            .collect(),
    }
    .column()
}
