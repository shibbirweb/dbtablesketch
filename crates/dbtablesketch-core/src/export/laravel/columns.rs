//! A table's columns as statements of a Laravel 13 `Schema::create` (EX-03.2;
//! `laravel-columns.ts`): the Blueprint method of the type with its modifiers, or `rawColumn` with
//! the type as the dialect's SQL writes it. Keys, unique constraints and indexes are not here,
//! since they have names and may be of several columns.

use super::column_types::{KeptType, LaravelDialect, TypeMethod};
use super::keys::is_split_name;
use super::php_text::{php_comment_lines, php_text};
use crate::export::primary_key::{ordered_primary_index, primary_key_column_ids, primary_key_name};
use crate::export::sql::{SqlColumnContext, on_one_line};
use crate::file_format::javascript_number_text;
use crate::model::{
    Column, ColumnDefault, ColumnType, Enum, IndexPart, SortOrder, Table, TypeParameter,
};
use crate::type_catalog::{TypeAttribute, find_catalog_type};

/// What a column's statement needs beyond the column and its table.
#[derive(Clone, Copy)]
pub struct LaravelColumnContext<'context> {
    /// The diagram's dialect.
    pub laravel: &'static LaravelDialect,
    /// The enum a column uses, when its type is a named enum.
    pub named_enum: Option<&'context Enum>,
    /// The name of the column's enum type as SQL writes it, where enums are types (PostgreSQL).
    pub enum_type_name: Option<&'context str>,
    /// Check clauses (`CHECK (...)`) that have to stand in the column (SQLite).
    pub checks: &'context [String],
    /// What the column's keys add after its modifiers, `->primary()` or `->unique()`.
    pub key_modifiers: &'context str,
}

/// A column as a migration writes it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LaravelColumn {
    /// The comment lines above the statement, then the statement. A line break inside an element
    /// is part of a PHP string, so only the start of an element may be indented.
    pub lines: Vec<String>,
    /// Laravel makes the column the primary key, unless the table has a `primary()` of its own.
    pub is_primary_key: bool,
}

/// How the start of a statement is written, which its modifiers depend on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct ColumnForm {
    /// The column counts by itself.
    pub is_counting: bool,
    /// Written with `rawColumn`.
    pub is_raw: bool,
}

/// The start of a statement, up to the modifiers every column has.
struct ColumnStart {
    /// `$table->integer('quantity')->unsigned()`.
    text: String,
    form: ColumnForm,
    is_primary_key: bool,
    /// Why the column is raw, or an empty text.
    comment: String,
}

impl ColumnStart {
    fn plain(text: String) -> Self {
        Self {
            text,
            form: ColumnForm::default(),
            is_primary_key: false,
            comment: String::new(),
        }
    }

    fn counting(text: String) -> Self {
        Self {
            form: ColumnForm {
                is_counting: true,
                is_raw: false,
            },
            is_primary_key: true,
            ..Self::plain(text)
        }
    }

    fn raw(column: &Column, definition: &str, checks: &[String], comment: String) -> Self {
        let mut words = vec![definition];
        words.extend(checks.iter().map(String::as_str));
        Self {
            form: ColumnForm {
                is_counting: false,
                is_raw: true,
            },
            comment,
            ..Self::plain(method_call(
                "rawColumn",
                column,
                &[php_text(&words.join(" "))],
            ))
        }
    }
}

const CHECKS_COMMENT: &str = "SQLite adds no check to a table that exists";

/// A column's type with the method that makes it.
pub(in crate::export) struct ResolvedType<'column> {
    /// The type the dialect keeps, or `None` when only SQL can say it.
    pub kept: Option<KeptType<'column>>,
    /// The catalog's name of the kept type; empty when only SQL can say it.
    pub type_name: String,
    /// The type's entry, also when it cannot take the params.
    pub method: Option<&'static TypeMethod>,
    /// The column is unsigned and its type can be.
    pub is_unsigned: bool,
}

impl<'column> ResolvedType<'column> {
    pub fn of(column: &'column Column, context: &LaravelColumnContext<'column>) -> Self {
        let laravel = context.laravel;
        let kept = (laravel.kept_type)(column, &sql_context(context));
        let type_name = kept
            .as_ref()
            .map_or_else(String::new, |kept| laravel.catalog_type_name(kept.name));
        let takes_unsigned = laravel.has_unsigned
            && find_catalog_type(laravel.dialect, &type_name)
                .is_some_and(|found| found.is_supported(TypeAttribute::Unsigned));
        Self {
            kept,
            method: laravel.method_of(&type_name),
            is_unsigned: column.unsigned && takes_unsigned,
            type_name,
        }
    }

    /// The column with its type as SQL writes it.
    fn raw_start(
        &self,
        column: &Column,
        context: &LaravelColumnContext<'_>,
        comment: Option<String>,
        counter: Option<&str>,
    ) -> ColumnStart {
        let written_column = Column {
            unsigned: self.is_unsigned,
            ..column.clone()
        };
        let mut sql_type = context
            .laravel
            .sql
            .column_type(&written_column, &sql_context(context));
        if let Some(counter) = counter {
            sql_type.push(' ');
            sql_type.push_str(counter);
        }
        let comment = comment.unwrap_or_else(|| {
            // A list of values may be long, so an enum is named without it.
            let has_values = self.kept.as_ref().is_some_and(|kept| kept.values.is_some());
            let shown_type = if has_values {
                &self.type_name
            } else {
                &sql_type
            };
            format!("No Blueprint method makes {shown_type}")
        });
        let mut start = ColumnStart::raw(column, &sql_type, context.checks, comment);
        start.form.is_counting = counter.is_some();
        start
    }

    /// MySQL's `tinyint(1)`, which is how it keeps a boolean.
    pub fn is_boolean(&self) -> bool {
        !self.is_unsigned
            && self.type_name == "tinyint"
            && self
                .kept
                .as_ref()
                .is_some_and(|kept| *kept.params == [TypeParameter::Number(1.0)])
    }

    /// The name of an integer type's method: `unsignedInteger` for an unsigned `integer`.
    fn integer_method_name(&self, method: &TypeMethod) -> String {
        if !self.is_unsigned {
            return method.method.to_owned();
        }
        let (first, rest) = method.method.split_at(1);
        format!("unsigned{}{rest}", first.to_ascii_uppercase())
    }

    /// The start of a column that counts by SQL Server's `identity`, or `None` when it does not
    /// count.
    fn identity_start(
        &self,
        table: &Table,
        column: &Column,
        context: &LaravelColumnContext<'_>,
    ) -> Option<ColumnStart> {
        let laravel = context.laravel;
        if !column.auto_increment {
            return None;
        }
        let counter = laravel.sql.auto_increment(column)?;
        // Laravel's `identity` starts at 1 and goes on by 1.
        let counting_method = self
            .method
            .and_then(|method| Some((method.method, method.increments?)))
            .filter(|_| counter == "IDENTITY(1,1)");
        let Some((method, increments)) = counting_method else {
            return Some(self.raw_start(column, context, None, Some(&counter)));
        };
        let primary_key = primary_key_column_ids(table);
        if primary_key.is_empty() || is_primary_key_in_sql(table, laravel) {
            let comment = format!(
                "Laravel makes a counting {} the primary key at once, which does not fit here",
                self.type_name
            );
            return Some(self.raw_start(column, context, Some(comment), Some(&counter)));
        }
        let is_whole_key = primary_key == [column.id.clone()];
        let text = if is_whole_key {
            increments_call(column, increments, laravel)
        } else {
            format!("{}->autoIncrement()", method_call(method, column, &[]))
        };
        Some(ColumnStart {
            is_primary_key: is_whole_key && primary_key_name(table).is_none(),
            ..ColumnStart::counting(text)
        })
    }

    /// The start of a column that counts by itself, or `None` when it is written as any other.
    fn counting_start(
        &self,
        table: &Table,
        column: &Column,
        context: &LaravelColumnContext<'_>,
    ) -> Option<ColumnStart> {
        let laravel = context.laravel;
        if laravel.names_primary_keys {
            return self.identity_start(table, column, context);
        }
        let primary_key = primary_key_column_ids(table);
        let is_whole_key = matches!(primary_key.as_slice(), [only] if *only == column.id);
        if laravel.counts_only_as_key {
            if !is_whole_key || !column.auto_increment {
                return None;
            }
            let key_in_column = laravel.sql.key_in_column(column)?;
            if !context.checks.is_empty() {
                let raw = ColumnStart::raw(
                    column,
                    key_in_column,
                    context.checks,
                    CHECKS_COMMENT.to_owned(),
                );
                return Some(ColumnStart {
                    form: ColumnForm {
                        is_counting: true,
                        is_raw: true,
                    },
                    is_primary_key: true,
                    ..raw
                });
            }
            let increments = self
                .method
                .and_then(|method| method.increments)
                .unwrap_or("increments");
            return Some(ColumnStart::counting(increments_call(
                column, increments, laravel,
            )));
        }
        let method = self.method?;
        let increments = method.increments?;
        if !(column.auto_increment || method.is_serial) {
            return None;
        }
        if is_whole_key && (self.is_unsigned || !laravel.has_unsigned) {
            return Some(ColumnStart::counting(increments_call(
                column, increments, laravel,
            )));
        }
        if laravel.has_identity && !is_whole_key {
            if !method.is_serial {
                let call = method_call(method.method, column, &[]);
                return Some(ColumnStart {
                    is_primary_key: false,
                    ..ColumnStart::counting(format!("{call}->generatedAs()"))
                });
            }
            // Without a `primary()` in the table, Laravel would make the serial its key.
            if primary_key.is_empty() {
                let comment = format!(
                    "Laravel makes a {} the primary key, which it is not here",
                    self.type_name
                );
                return Some(ColumnStart {
                    form: ColumnForm {
                        is_counting: true,
                        is_raw: true,
                    },
                    ..self.raw_start(column, context, Some(comment), None)
                });
            }
        }
        let call = method_call(&self.integer_method_name(method), column, &[]);
        Some(ColumnStart::counting(format!("{call}->autoIncrement()")))
    }

    fn start(
        &self,
        table: &Table,
        column: &Column,
        context: &LaravelColumnContext<'_>,
    ) -> ColumnStart {
        if let Some(counting) = self.counting_start(table, column, context) {
            return counting;
        }
        let written = self
            .kept
            .as_ref()
            .zip(self.method)
            .and_then(|(kept, method)| {
                method
                    .arguments
                    .written(kept)
                    .map(|arguments| (method, arguments))
            });
        let Some((method, arguments)) = written else {
            return self.raw_start(column, context, None, None);
        };
        if !context.checks.is_empty() {
            return self.raw_start(column, context, Some(CHECKS_COMMENT.to_owned()), None);
        }
        if method.increments.is_some() {
            let method_name = if self.is_boolean() {
                "boolean".to_owned()
            } else {
                self.integer_method_name(method)
            };
            return ColumnStart::plain(method_call(&method_name, column, &[]));
        }
        let unsigned = if self.is_unsigned { "->unsigned()" } else { "" };
        let call = method_call(method.method, column, &arguments);
        ColumnStart::plain(format!("{call}{unsigned}"))
    }

    /// Whether Laravel's `useCurrent()` writes this expression for the type.
    pub fn is_current_time(&self, expression: &str, laravel: &LaravelDialect) -> bool {
        const CURRENT_TIME: &str = "current_timestamp";
        let Some((word, rest)) = expression.split_at_checked(CURRENT_TIME.len()) else {
            return false;
        };
        let takes_current_time = self.method.is_some_and(|method| method.takes_current_time);
        if !takes_current_time || !word.eq_ignore_ascii_case(CURRENT_TIME) {
            return false;
        }
        if rest.is_empty() && !laravel.current_time_has_precision {
            return true;
        }
        let digits = if rest.is_empty() {
            Some("")
        } else {
            rest.strip_prefix('(')
                .and_then(|inside| inside.strip_suffix(')'))
        };
        let Some(digits) = digits.filter(|digits| {
            laravel.current_time_has_precision && digits.bytes().all(|byte| byte.is_ascii_digit())
        }) else {
            return false;
        };
        let precision = match self.kept.as_ref().and_then(|kept| kept.params.first()) {
            None => Some(0.0),
            Some(TypeParameter::Number(number)) => Some(*number),
            Some(TypeParameter::Text(_)) => None,
        };
        let written_precision = if digits.is_empty() {
            Some(0.0)
        } else {
            digits.parse::<f64>().ok()
        };
        precision.is_some() && precision == written_precision
    }

    fn default_modifier(
        &self,
        value: &ColumnDefault,
        laravel: &LaravelDialect,
        is_raw: bool,
    ) -> String {
        let by_value = match value {
            ColumnDefault::Null => return String::new(),
            // Laravel reads `useCurrent()` in its types' methods only, never on a raw column.
            ColumnDefault::Expression { value } => {
                if !is_raw && self.is_current_time(value, laravel) {
                    return "->useCurrent()".to_owned();
                }
                None
            }
            ColumnDefault::String { value } => {
                (!(laravel.is_default_text_raw)(value)).then(|| php_text(value))
            }
            ColumnDefault::Number { value } => (!(laravel.is_default_number_raw)(&self.type_name))
                .then(|| javascript_number_text(*value)),
            ColumnDefault::Boolean { value } => {
                (!(laravel.is_default_number_raw)(&self.type_name)).then(|| value.to_string())
            }
        };
        let written = by_value
            .unwrap_or_else(|| format!("DB::raw({})", php_text(&laravel.sql.default_value(value))));
        format!("->default({written})")
    }
}

/// Whether only SQL writes the primary key as it is: Laravel's `primary()` knows no order, and
/// splits a name.
pub fn is_primary_key_in_sql(table: &Table, laravel: &LaravelDialect) -> bool {
    let is_descending = |part: &IndexPart| match part {
        IndexPart::Column { order, .. } | IndexPart::Expression { order, .. } => {
            *order == SortOrder::Desc
        }
    };
    laravel.names_primary_keys
        && (primary_key_name(table).is_some_and(is_split_name)
            || ordered_primary_index(table, laravel.sql)
                .is_some_and(|index| index.parts.iter().any(is_descending)))
}

/// What the dialect's SQL needs of the context.
pub(in crate::export) fn sql_context<'context>(
    context: &LaravelColumnContext<'context>,
) -> SqlColumnContext<'context> {
    SqlColumnContext {
        named_enum: context.named_enum,
        enum_type_name: context.enum_type_name,
    }
}

/// `$table->method('name', arguments)`.
fn method_call(method: &str, column: &Column, arguments: &[String]) -> String {
    let mut written = vec![php_text(&column.name)];
    written.extend_from_slice(arguments);
    format!("$table->{method}({})", written.join(", "))
}

/// `id()` for a counting `bigint` named `id`, and for any counting `id` where all are one size.
fn increments_call(column: &Column, increments: &str, laravel: &LaravelDialect) -> String {
    if column.name == "id" && (increments == "bigIncrements" || laravel.counts_only_as_key) {
        "$table->id()".to_owned()
    } else {
        method_call(increments, column, &[])
    }
}

/// `nullable()`, the default and the comment of a column, in this order.
pub fn column_modifiers(
    table: &Table,
    column: &Column,
    context: &LaravelColumnContext<'_>,
    form: ColumnForm,
) -> String {
    let laravel = context.laravel;
    let mut modifiers = String::new();
    if column.nullable && !form.is_counting && !primary_key_column_ids(table).contains(&column.id) {
        modifiers.push_str("->nullable()");
    }
    // A counting column takes its values from the counter, not from a default.
    if let Some(value) = column.default.as_ref().filter(|_| !form.is_counting) {
        let resolved = ResolvedType::of(column, context);
        modifiers.push_str(&resolved.default_modifier(value, laravel, form.is_raw));
    }
    if !column.comment.is_empty() && !laravel.sql.comment_lines() && !laravel.sql.has_descriptions()
    {
        modifiers.push_str(&format!("->comment({})", php_text(&column.comment)));
    }
    modifiers
}

/// The column's comment as `//` lines, where the database keeps no comments (SQLite).
pub fn column_comment_lines(column: &Column, laravel: &LaravelDialect) -> Vec<String> {
    if column.comment.is_empty() || !laravel.sql.comment_lines() {
        return Vec::new();
    }
    php_comment_lines(&column.comment)
}

/// The column's statement, with the comment lines above it.
pub fn column_statement(
    table: &Table,
    column: &Column,
    context: &LaravelColumnContext<'_>,
) -> LaravelColumn {
    let start = ResolvedType::of(column, context).start(table, column, context);
    let modifiers = column_modifiers(table, column, context, start.form);
    let comment = if start.comment.is_empty() {
        String::new()
    } else {
        format!(
            " {}",
            php_comment_lines(&on_one_line(&start.comment)).concat()
        )
    };
    let mut lines = column_comment_lines(column, context.laravel);
    lines.push(format!(
        "{}{modifiers}{};{comment}",
        start.text, context.key_modifiers
    ));
    LaravelColumn {
        lines,
        is_primary_key: start.is_primary_key,
    }
}

/// The `timestamps()` of a table.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TimestampsStatement {
    /// `$table->timestamps();`.
    pub statement: String,
    /// The place of `created_at` among the columns; `updated_at` follows it.
    pub first_position: usize,
}

/// `timestamps()` for a `created_at` and an `updated_at` that stand one after the other and are
/// what it makes; `None` when the table has no such two.
pub fn timestamps_statement(
    table: &Table,
    laravel: &LaravelDialect,
) -> Option<TimestampsStatement> {
    let primary_key = primary_key_column_ids(table);
    let is_timestamp = |column: &Column, name: &str, wanted_type_name: &str| {
        column.name == name
            && matches!(
                &column.column_type,
                ColumnType::Named { name: type_name, params, array_dims: 0, values: None }
                    if params.is_empty()
                        && laravel.catalog_type_name(type_name) == wanted_type_name
            )
            && column.nullable
            && !column.unique
            && !primary_key.contains(&column.id)
            && column.default.is_none()
            && column.comment.is_empty()
            && column.checks.is_empty()
    };
    laravel
        .timestamps
        .iter()
        .find_map(|(type_name, arguments)| {
            let first_position = table.columns.windows(2).position(|pair| {
                is_timestamp(&pair[0], "created_at", type_name)
                    && is_timestamp(&pair[1], "updated_at", type_name)
            })?;
            Some(TimestampsStatement {
                statement: format!("$table->timestamps({arguments});"),
                first_position,
            })
        })
}

/// Whether `foreignId()` makes the column's type: a `bigint`, unsigned where there is such a thing.
pub fn is_foreign_id_column(column: &Column, laravel: &LaravelDialect) -> bool {
    matches!(
        &column.column_type,
        ColumnType::Named { name, array_dims: 0, .. } if laravel.catalog_type_name(name) == "bigint"
    ) && !column.auto_increment
        && (column.unsigned || !laravel.has_unsigned)
}
