//! `dialect.change` (DB-14.1, DB-14.2; `change-dialect.ts` in the TypeScript core): switches the
//! diagram's dialect and converts what the other dialect writes differently, as the design
//! preview's switch does: every column type becomes the nearest type in the registry (unknown
//! types are kept), known default functions are rewritten, and enums move between named enums,
//! values on the column and a check of the values, where a default's cast to the enum goes too. A
//! column also loses `unsigned` and auto increment where the dialect has no place for them
//! (DB-10.8), and an identity column becomes an auto increment one or the other way (CO-07.6).
//! Reports every column whose type had no exact match, that lost one of these or whose
//! default still casts to its enum. Every change goes through the recorder, so the switch is one
//! undo step.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::conversions::{
    DIALECTS_WITH_NAMED_ENUMS, DialectConversion, MappedParams, StandInType, TypeLimit,
    find_dialect_conversion,
};
use super::values_check::values_check_expression;
use crate::column_type_text::{column_type_text, type_parameter_text};
use crate::file_format::javascript_number_text;
use crate::identity_columns::{
    DEFAULT_IDENTITY, can_be_identity, has_identity_columns, set_identity,
};
use crate::model::{
    Check, Column, ColumnDefault, ColumnType, Diagram, Dialect, Enum, EnumValue, Id, Identity,
    IndexKind, IndexPart, Table, TypeParameter,
};
use crate::operations::{DefaultWithoutEnum, EnumTypeName, OperationContext, default_without_enum};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::type_catalog::{
    SqliteAffinity, TypeAttribute, TypeFamily, find_catalog_type, normalized_type_name,
    sqlite_affinity, takes_any_type_name,
};

/// A column whose type had no exact match in the dialect switched to (`ColumnWithoutExactMatch`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ColumnWithoutExactMatch {
    /// The column's table.
    pub table_id: Id,
    /// The column.
    pub column_id: Id,
    /// The table's name.
    pub table_name: String,
    /// The column's name.
    pub column_name: String,
    /// The type before the switch, as people read it.
    pub old_type: String,
    /// The type after the switch, as people read it.
    pub new_type: String,
}

/// What a `dialect.change` did (`DialectChangeReport`), returned in `apply`'s `dialect_change`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DialectChangeReport {
    /// The dialect before.
    pub from: Dialect,
    /// The dialect after.
    pub to: Dialect,
    /// Every column without an exact match, in document order.
    pub columns_without_exact_match: Vec<ColumnWithoutExactMatch>,
}

/// A converted type and whether it holds the old type's values exactly.
#[derive(Debug, Clone, PartialEq)]
pub struct ConvertedType {
    /// The type in the dialect switched to.
    pub column_type: ColumnType,
    /// Whether it is an exact match.
    pub is_exact: bool,
}

/// The parameters an entry gives, as a column holds them.
fn column_params(params: MappedParams) -> Vec<TypeParameter> {
    match params {
        MappedParams::Numbers(numbers) => {
            numbers.iter().copied().map(TypeParameter::Number).collect()
        }
        MappedParams::Word(word) => vec![TypeParameter::Text(word.to_string())],
    }
}

/// Whether a column's parameters read as an entry's, in any letter case, as JavaScript's
/// `String(param)` writes each.
fn same_params(params: &[TypeParameter], wanted: MappedParams) -> bool {
    let wanted = column_params(wanted);
    params.len() == wanted.len()
        && params.iter().zip(&wanted).all(|(param, other)| {
            type_parameter_text(param).to_lowercase() == type_parameter_text(other).to_lowercase()
        })
}

/// The number a parameter holds, also when it was written as text.
fn parameter_number(param: &TypeParameter) -> Option<f64> {
    match param {
        TypeParameter::Number(number) => Some(*number),
        TypeParameter::Text(text) => text.trim().parse().ok(),
    }
}

/// The parameters brought under the limit (`withinLimit`), or `None` when they are not over it.
fn limited_params(params: &[TypeParameter], limit: &TypeLimit) -> Option<Vec<TypeParameter>> {
    let is_over =
        |param: &TypeParameter, most: f64| parameter_number(param).is_some_and(|it| it > most);
    if !is_over(params.first()?, limit.largest) {
        return None;
    }
    Some(match limit.first_param {
        None => params.to_vec(),
        Some(MappedParams::Numbers(&[most])) => params
            .iter()
            .map(|param| {
                if is_over(param, most) {
                    TypeParameter::Number(most)
                } else {
                    param.clone()
                }
            })
            .collect(),
        Some(first_param) => column_params(first_param),
    })
}

/// The nearest type for a named type in the dialect switched to (`convertNamedType`). Parameters
/// are kept unless the entry gives its own (`timestamp(6)` becomes `datetime(6)`); an integer
/// type that takes none drops them, since MySQL's display width means nothing elsewhere
/// (`int(11)` is `integer`), unless both dialects write it (`tinyint(1)` in MySQL and MariaDB).
/// A kept type is exact when the dialect knows it; array brackets need a type that takes them.
/// Where values become checks (SQLite, SQL Server), the conversion says which type an array and an
/// enum get, and no type holds values. A parameter over the new type's limit is brought under it.
pub fn convert_named_type(
    type_name: &str,
    params: &[TypeParameter],
    array_dims: u32,
    values: Option<&Vec<String>>,
    conversion: &DialectConversion,
) -> ConvertedType {
    let normalized = normalized_type_name(type_name);
    if let Some(as_checks) = conversion.values_become_checks
        && (array_dims > 0 || normalized == "enum")
    {
        let StandInType { name, params } = if array_dims > 0 {
            as_checks.arrays
        } else {
            as_checks.values
        };
        return ConvertedType {
            column_type: ColumnType::Named {
                name: name.to_string(),
                params: column_params(params),
                array_dims: 0,
                values: None,
            },
            is_exact: false,
        };
    }
    let mapping = conversion
        .types
        .iter()
        .copied()
        .flatten()
        .find(|candidate| {
            candidate.from == normalized
                && candidate
                    .from_params
                    .is_none_or(|from_params| same_params(params, from_params))
        });
    let name = mapping.map_or(type_name, |mapping| mapping.to);
    let catalog_type = find_catalog_type(conversion.to, name);
    let is_width_only = !conversion.keeps_display_widths
        && catalog_type.is_some_and(|catalog_type| {
            catalog_type.family == TypeFamily::Integer && catalog_type.params.is_empty()
        });
    let params = if is_width_only {
        Vec::new()
    } else {
        match mapping.and_then(|mapping| mapping.to_params) {
            Some(to_params) => column_params(to_params),
            None => params.to_vec(),
        }
    };
    let holds_arrays = array_dims == 0
        || catalog_type.is_some_and(|catalog_type| catalog_type.is_supported(TypeAttribute::Array));
    let is_known_name = catalog_type.is_some() || takes_any_type_name(conversion.to);
    let is_exact = mapping.map_or(is_known_name, |mapping| mapping.is_exact) && holds_arrays;
    let limit = conversion
        .type_limits
        .iter()
        .find(|limit| limit.type_name == name)
        .and_then(|limit| Some((limit, limited_params(&params, limit)?)));
    let (name, params, is_exact) = match limit {
        Some((limit, params)) => (limit.to, params, is_exact && limit.is_exact),
        None => (name, params, is_exact),
    };
    ConvertedType {
        column_type: ColumnType::Named {
            name: name.to_string(),
            params,
            array_dims,
            values: values
                .filter(|_| conversion.values_become_checks.is_none())
                .cloned(),
        },
        is_exact,
    }
}

/// A default function written the other dialect's way (`now()`, `CURRENT_TIMESTAMP`), or `None`
/// when the default stays as it is (`convertDefault`). The column's new type counts, since SQL
/// Server has another function for a time with an offset.
pub fn converted_default(
    default: Option<&ColumnDefault>,
    new_type: &ColumnType,
    conversion: &DialectConversion,
) -> Option<ColumnDefault> {
    let Some(ColumnDefault::Expression { value }) = default else {
        return None;
    };
    let new_type_name = match new_type {
        ColumnType::Named { name, .. } => Some(name.as_str()),
        ColumnType::NamedEnum { .. } => None,
    };
    let rewritten = conversion.rewritten_default(&value.trim().to_lowercase(), new_type_name)?;
    Some(ColumnDefault::Expression {
        value: rewritten.to_string(),
    })
}

/// A type with this name and nothing else.
fn plain_type(name: &str) -> ColumnType {
    ColumnType::Named {
        name: name.to_string(),
        params: Vec::new(),
        array_dims: 0,
        values: None,
    }
}

fn has_integer_affinity(column_type: &ColumnType) -> bool {
    matches!(column_type, ColumnType::Named { name, .. }
        if sqlite_affinity(name) == SqliteAffinity::Integer)
}

/// Whether the column alone is the table's primary key, by its flag or by the primary index
/// (`isWholePrimaryKey`).
fn is_whole_primary_key(table: &Table, column: &Column) -> bool {
    let flagged_count = table
        .columns
        .iter()
        .filter(|candidate| candidate.primary_key)
        .count();
    if flagged_count > 0 {
        return flagged_count == 1 && column.primary_key;
    }
    let primary = table
        .indexes
        .iter()
        .find(|index| index.kind == IndexKind::Primary);
    primary.is_some_and(|primary| {
        matches!(primary.parts.as_slice(), [IndexPart::Column { column_id, .. }]
            if *column_id == column.id)
    })
}

/// Whether the dialect counts in a column of this type; a type it does not know is left as it is.
fn can_count_by_itself(dialect: Dialect, column_type: &ColumnType) -> bool {
    match column_type {
        ColumnType::Named { name, .. } => find_catalog_type(dialect, name)
            .is_none_or(|found| found.is_supported(TypeAttribute::AutoIncrement)),
        ColumnType::NamedEnum { .. } => false,
    }
}

/// The state of one switch: enum names for the report, the named enums' values and the
/// columns found so far without an exact match.
struct DialectChange {
    conversion: &'static DialectConversion,
    enum_names: HashMap<Id, String>,
    enum_type_names: HashMap<Id, EnumTypeName>,
    enum_values: HashMap<Id, Vec<String>>,
    columns_without_exact_match: Vec<ColumnWithoutExactMatch>,
}

impl DialectChange {
    fn new(context: &OperationContext<'_>, conversion: &'static DialectConversion) -> Self {
        let enums = &context.document.schema.enums;
        Self {
            conversion,
            enum_names: enums
                .iter()
                .map(|named_enum| (named_enum.id.clone(), named_enum.name.clone()))
                .collect(),
            enum_type_names: enums
                .iter()
                .map(|named_enum| {
                    let type_name = EnumTypeName::of(named_enum, &context.document.schema.schemas);
                    (named_enum.id.clone(), type_name)
                })
                .collect(),
            enum_values: enums
                .iter()
                .map(|named_enum| {
                    let values = named_enum.values.iter().map(|value| value.name.clone());
                    (named_enum.id.clone(), values.collect())
                })
                .collect(),
            columns_without_exact_match: Vec::new(),
        }
    }

    fn has_named_enums_after(&self) -> bool {
        DIALECTS_WITH_NAMED_ENUMS.contains(&self.conversion.to)
    }

    fn has_named_enums_before(&self) -> bool {
        DIALECTS_WITH_NAMED_ENUMS.contains(&self.conversion.from)
    }

    /// `<table>_<column>`, numbered from `_2` while the name is taken, ignoring case (CO-09.5).
    fn unique_enum_name(context: &OperationContext<'_>, base_name: &str) -> String {
        let taken: Vec<String> = context
            .document
            .schema
            .enums
            .iter()
            .map(|named_enum| named_enum.name.to_lowercase())
            .collect();
        let mut name = base_name.to_string();
        let mut number = 2;
        while taken.contains(&name.to_lowercase()) {
            name = format!("{base_name}_{number}");
            number += 1;
        }
        name
    }

    /// A column's own values become a named enum of its own; `set` has no exact match.
    fn named_enum_for(
        &mut self,
        context: &mut OperationContext<'_>,
        table_position: usize,
        column: &Column,
        values: &[String],
    ) -> ColumnType {
        let table = &context.document.schema.tables[table_position];
        let base_name = format!("{}_{}", table.name, column.name);
        let schema_id = table.schema_id.clone();
        let name = Self::unique_enum_name(context, &base_name);
        let named_enum = Enum {
            id: (context.new_id)(),
            schema_id,
            name,
            values: values
                .iter()
                .map(|value| EnumValue {
                    name: value.clone(),
                    comment: String::new(),
                })
                .collect(),
            comment: String::new(),
        };
        let enum_id = named_enum.id.clone();
        self.enum_names
            .insert(enum_id.clone(), named_enum.name.clone());
        let end = context.document.schema.enums.len();
        context.recorder.insert_at(
            context.document,
            |document| &mut document.schema.enums,
            end,
            named_enum,
        );
        context.change.touch([enum_id.as_str()]);
        ColumnType::NamedEnum {
            enum_id,
            array_dims: column_array_dims(&column.column_type),
        }
    }

    fn convert_type(
        &mut self,
        context: &mut OperationContext<'_>,
        table_position: usize,
        column: &Column,
    ) -> ConvertedType {
        match &column.column_type {
            ColumnType::NamedEnum {
                enum_id,
                array_dims,
            } => {
                if self.has_named_enums_after() {
                    return ConvertedType {
                        column_type: column.column_type.clone(),
                        is_exact: true,
                    };
                }
                // The named enum's values are copied into the column, as MySQL writes them.
                let values = self.enum_values.get(enum_id).cloned().unwrap_or_default();
                convert_named_type("enum", &[], *array_dims, Some(&values), self.conversion)
            }
            ColumnType::Named {
                name,
                params,
                array_dims,
                values,
            } => match values {
                Some(values) if self.has_named_enums_after() && !self.has_named_enums_before() => {
                    let is_enum = name.trim().to_lowercase() == "enum";
                    ConvertedType {
                        column_type: self.named_enum_for(context, table_position, column, values),
                        is_exact: is_enum,
                    }
                }
                _ => {
                    convert_named_type(name, params, *array_dims, values.as_ref(), self.conversion)
                }
            },
        }
    }

    /// The values an enum column chooses one of; none for a `set` or an array of enums
    /// (`enumValues`).
    fn enum_values_of(&self, column_type: &ColumnType) -> Vec<String> {
        match column_type {
            ColumnType::NamedEnum {
                enum_id,
                array_dims: 0,
            } => self.enum_values.get(enum_id).cloned().unwrap_or_default(),
            ColumnType::Named {
                name,
                array_dims: 0,
                values: Some(values),
                ..
            } if name.trim().to_lowercase() == "enum" => values.clone(),
            _ => Vec::new(),
        }
    }

    /// What becomes of the default of a column whose named enum becomes values
    /// (`defaultWithoutItsEnum`).
    fn default_without_its_enum(&self, column: &Column) -> DefaultWithoutEnum {
        let ColumnType::NamedEnum { enum_id, .. } = &column.column_type else {
            return DefaultWithoutEnum::Unchanged;
        };
        match self.enum_type_names.get(enum_id) {
            Some(enum_name) if !self.has_named_enums_after() => {
                default_without_enum(column.default.as_ref(), enum_name)
            }
            _ => DefaultWithoutEnum::Unchanged,
        }
    }

    fn convert_column(
        &mut self,
        context: &mut OperationContext<'_>,
        table_position: usize,
        column_position: usize,
    ) {
        let column =
            context.document.schema.tables[table_position].columns[column_position].clone();
        let mut old_type_text = column_type_text(&column.column_type, &self.enum_names);
        let checked_values = if self.conversion.values_become_checks.is_some() {
            self.enum_values_of(&column.column_type)
        } else {
            Vec::new()
        };
        let converted = self.convert_type(context, table_position, &column);
        let table = &context.document.schema.tables[table_position];
        let had_identities = has_identity_columns(self.conversion.from);
        let gets_identities = has_identity_columns(self.conversion.to);
        let counts = column.auto_increment
            || ((had_identities || gets_identities) && column.identity.is_some());
        let is_counting_key = counts
            && is_whole_primary_key(table, &column)
            && has_integer_affinity(&converted.column_type);
        let counts_only_integer_key = self.conversion.counts_only_integer_primary_key;
        let new_type = if counts_only_integer_key && is_counting_key {
            plain_type("integer")
        } else {
            converted.column_type
        };
        // A default that still casts to the enum is one the new dialect does not read.
        let mut kept_default = String::new();
        let new_default = match self.default_without_its_enum(&column) {
            DefaultWithoutEnum::Text(text) => Some(text),
            DefaultWithoutEnum::KeepsCast => {
                if let Some(ColumnDefault::Expression { value }) = &column.default {
                    kept_default = format!(" default {value}");
                }
                None
            }
            DefaultWithoutEnum::Unchanged => {
                converted_default(column.default.as_ref(), &new_type, self.conversion)
            }
        };
        let loses_unsigned = self.conversion.drops_unsigned && column.unsigned;
        let can_count = if counts_only_integer_key {
            is_counting_key
        } else if gets_identities {
            can_be_identity(&new_type)
        } else {
            !had_identities || can_count_by_itself(self.conversion.to, &new_type)
        };
        let stops_counting = counts && !can_count;
        // The seed and increment only SQL Server has (CO-07.6).
        let lost_identity = column
            .identity
            .as_ref()
            .filter(|identity| had_identities && **identity != DEFAULT_IDENTITY);
        let mut new_type_text = column_type_text(&new_type, &self.enum_names);
        if loses_unsigned {
            old_type_text.push_str(" unsigned");
        }
        if let Some(Identity { seed, increment }) = lost_identity {
            old_type_text.push_str(&format!(
                " identity({},{})",
                javascript_number_text(*seed),
                javascript_number_text(*increment)
            ));
            if !stops_counting {
                new_type_text.push_str(" auto_increment");
            }
        } else if stops_counting {
            old_type_text.push_str(" auto_increment");
        }
        let has_lost_identity = lost_identity.is_some();
        let mut new_column = column.clone();
        new_column.column_type = new_type;
        new_column.unsigned &= !loses_unsigned;
        set_identity(&mut new_column, counts && can_count);
        if !gets_identities {
            new_column.identity = column.identity.clone().filter(|_| !had_identities);
        }
        if new_default.is_some() {
            new_column.default = new_default;
        }
        let touched = [column.id.clone(), table.id.clone()];
        let table_name = table.name.clone();
        let column_of = column_at(table_position, column_position);
        if new_column != column {
            context
                .recorder
                .replace(context.document, column_of, new_column);
            context.change.touch(touched.iter().map(String::as_str));
        }
        if let Some(as_checks) = self.conversion.values_become_checks
            && !checked_values.is_empty()
        {
            // The values an enum column loses become one more check on it (`addValuesCheck`).
            let check = Check {
                id: (context.new_id)(),
                name: None,
                expression: values_check_expression(
                    &column.name,
                    &checked_values,
                    as_checks.words_needing_quotes,
                ),
            };
            context.change.touch([check.id.as_str()]);
            context.change.touch(touched.iter().map(String::as_str));
            context.recorder.insert_at(
                context.document,
                move |document| &mut column_of(document).checks,
                column.checks.len(),
                check,
            );
        }
        if !converted.is_exact
            || loses_unsigned
            || stops_counting
            || has_lost_identity
            || !kept_default.is_empty()
        {
            let [column_id, table_id] = touched;
            self.columns_without_exact_match
                .push(ColumnWithoutExactMatch {
                    table_id,
                    column_id,
                    table_name,
                    column_name: column.name,
                    old_type: format!("{old_type_text}{kept_default}"),
                    new_type: format!("{new_type_text}{kept_default}"),
                });
        }
    }

    /// The diagram's default column type (CO-18.2) follows, so new columns fit the dialect.
    /// Where only an `integer` key counts, a whole number type becomes `integer`, so a new id can
    /// count.
    fn convert_default_column_type(&self, context: &mut OperationContext<'_>) {
        let ColumnType::Named {
            name,
            params,
            array_dims,
            values,
        } = &context.document.settings.default_column_type
        else {
            return;
        };
        let nearest_type =
            convert_named_type(name, params, *array_dims, values.as_ref(), self.conversion)
                .column_type;
        let converted = if self.conversion.counts_only_integer_primary_key
            && has_integer_affinity(&nearest_type)
        {
            plain_type("integer")
        } else {
            nearest_type
        };
        if converted != context.document.settings.default_column_type {
            context.recorder.replace(
                context.document,
                |document| &mut document.settings.default_column_type,
                converted,
            );
        }
    }

    /// Named enums go when the dialect has none: every column using one now holds its values.
    fn remove_named_enums(&self, context: &mut OperationContext<'_>) {
        if self.has_named_enums_after() {
            return;
        }
        for position in (0..context.document.schema.enums.len()).rev() {
            let enum_id = context.document.schema.enums[position].id.clone();
            context.recorder.remove_at(
                context.document,
                |document| &mut document.schema.enums,
                position,
            );
            context.change.touch([enum_id.as_str()]);
        }
    }
}

/// The column at these positions, for the recorder.
fn column_at(
    table_position: usize,
    column_position: usize,
) -> impl Fn(&mut Diagram) -> &mut Column + Copy {
    move |document| &mut document.schema.tables[table_position].columns[column_position]
}

fn column_array_dims(column_type: &ColumnType) -> u32 {
    match column_type {
        ColumnType::NamedEnum { array_dims, .. } | ColumnType::Named { array_dims, .. } => {
            *array_dims
        }
    }
}

/// The dialect's name in the file format (`postgresql`).
fn dialect_value(dialect: Dialect) -> Value {
    serde_json::to_value(dialect).unwrap_or(Value::Null)
}

/// Switches the diagram to `dialect` and converts it; `unsupported` when this core has no
/// conversion for the pair.
pub fn change_dialect(
    context: &mut OperationContext<'_>,
    dialect: Dialect,
) -> Result<DialectChangeReport, CoreFailure> {
    let from = context.document.dialect;
    if from == dialect {
        return Ok(DialectChangeReport {
            from,
            to: dialect,
            columns_without_exact_match: Vec::new(),
        });
    }
    let Some(conversion) = find_dialect_conversion(from, dialect) else {
        let from_value = dialect_value(from);
        let to_value = dialect_value(dialect);
        return Err(CoreFailure::with_details(
            ErrorCode::Unsupported,
            format!(
                "This core cannot convert a diagram from {} to {} yet",
                from_value.as_str().unwrap_or_default(),
                to_value.as_str().unwrap_or_default()
            ),
            Map::from_iter([
                ("from".to_string(), from_value),
                ("to".to_string(), to_value),
            ]),
        ));
    };
    let mut dialect_change = DialectChange::new(context, conversion);
    for table_position in 0..context.document.schema.tables.len() {
        let column_count = context.document.schema.tables[table_position].columns.len();
        for column_position in 0..column_count {
            dialect_change.convert_column(context, table_position, column_position);
        }
    }
    dialect_change.convert_default_column_type(context);
    dialect_change.remove_named_enums(context);
    context
        .recorder
        .replace(context.document, |document| &mut document.dialect, dialect);
    let diagram_id = context.document.id.clone();
    context.change.touch([diagram_id.as_str()]);
    // A table shows its schema in some dialects only (DB-09.7).
    let tables = context.document.schema.tables.iter();
    let in_schemas = tables.filter(|table| table.schema_id.is_some());
    context
        .change
        .touch(in_schemas.map(|table| table.id.as_str()));
    context.change.mark_schema_changed();
    Ok(DialectChangeReport {
        from,
        to: dialect,
        columns_without_exact_match: dialect_change.columns_without_exact_match,
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn named(name: &str, params: Vec<TypeParameter>, array_dims: u32) -> ColumnType {
        ColumnType::Named {
            name: name.to_string(),
            params,
            array_dims,
            values: None,
        }
    }

    fn convert(from: Dialect, to: Dialect, column_type: &ColumnType) -> ConvertedType {
        let conversion = find_dialect_conversion(from, to).expect("a conversion");
        let ColumnType::Named {
            name,
            params,
            array_dims,
            values,
        } = column_type
        else {
            panic!("a named type");
        };
        convert_named_type(name, params, *array_dims, values.as_ref(), conversion)
    }

    #[test]
    fn maps_types_with_their_parameters_as_the_typescript_core_does() {
        let number = TypeParameter::Number;
        let tinyint_one = convert(
            Dialect::Mysql,
            Dialect::Postgresql,
            &named("tinyint", vec![number(1.0)], 0),
        );
        assert_eq!(tinyint_one.column_type, named("boolean", vec![], 0));
        assert!(!tinyint_one.is_exact);
        let display_width = convert(
            Dialect::Mysql,
            Dialect::Postgresql,
            &named("INT", vec![number(11.0)], 0),
        );
        assert_eq!(display_width.column_type, named("integer", vec![], 0));
        assert!(display_width.is_exact);
        let kept_precision = convert(
            Dialect::Postgresql,
            Dialect::Mysql,
            &named("timestamp", vec![number(6.0)], 0),
        );
        assert_eq!(
            kept_precision.column_type,
            named("datetime", vec![number(6.0)], 0)
        );
        let unknown = convert(
            Dialect::Postgresql,
            Dialect::Mysql,
            &named("citext", vec![], 0),
        );
        assert_eq!(unknown.column_type, named("citext", vec![], 0));
        assert!(!unknown.is_exact);
        let text_array = convert(
            Dialect::Postgresql,
            Dialect::Mysql,
            &named("text", vec![], 1),
        );
        assert!(!text_array.is_exact, "MySQL text takes no array brackets");
    }

    #[test]
    fn rewrites_known_default_functions_only() {
        let conversion =
            find_dialect_conversion(Dialect::Mysql, Dialect::Postgresql).expect("a conversion");
        let current = ColumnDefault::Expression {
            value: " Current_Timestamp ".to_string(),
        };
        assert_eq!(
            converted_default(Some(&current), &plain_type("timestamptz"), conversion),
            Some(ColumnDefault::Expression {
                value: "now()".to_string()
            })
        );
        let other = ColumnDefault::Expression {
            value: "uuid()".to_string(),
        };
        assert_eq!(
            converted_default(Some(&other), &plain_type("uuid"), conversion),
            None
        );
        let text = ColumnDefault::String {
            value: "now()".to_string(),
        };
        assert_eq!(
            converted_default(Some(&text), &plain_type("text"), conversion),
            None
        );
    }

    /// Each type converted from the first dialect to the second, with whether it is exact.
    fn assert_conversions(from: Dialect, to: Dialect, expected: &[(&str, ColumnType, bool)]) {
        for (type_name, column_type, is_exact) in expected {
            let converted = convert(from, to, &named(type_name, vec![], 0));
            assert_eq!(converted.column_type, *column_type, "{type_name}");
            assert_eq!(converted.is_exact, *is_exact, "{type_name}");
        }
    }

    // AC: DB-11.4
    #[test]
    fn mariadb_to_mysql_maps_its_own_types_and_reports_each() {
        let with_length = |name, length| named(name, vec![TypeParameter::Number(length)], 0);
        assert_conversions(
            Dialect::Mariadb,
            Dialect::Mysql,
            &[
                ("uuid", with_length("char", 36.0), false),
                ("inet4", with_length("varchar", 15.0), false),
                ("inet6", with_length("varchar", 39.0), false),
                ("xmltype", named("longtext", vec![], 0), false),
                ("bigint", named("bigint", vec![], 0), true),
            ],
        );
    }

    // AC: DB-11.4
    #[test]
    fn mariadb_and_postgresql_keep_uuid_and_map_the_address_types() {
        assert_conversions(
            Dialect::Mariadb,
            Dialect::Postgresql,
            &[
                ("uuid", named("uuid", vec![], 0), true),
                ("inet4", named("inet", vec![], 0), true),
                ("inet6", named("inet", vec![], 0), true),
                ("xmltype", named("xml", vec![], 0), false),
                ("int", named("integer", vec![], 0), true),
            ],
        );
        assert_conversions(
            Dialect::Postgresql,
            Dialect::Mariadb,
            &[
                ("uuid", named("uuid", vec![], 0), true),
                ("inet", named("inet6", vec![], 0), false),
                ("jsonb", named("json", vec![], 0), true),
            ],
        );
    }

    // AC: DB-11.4
    #[test]
    fn mariadb_and_postgresql_default_functions_are_rewritten_into_each_other() {
        let rewritten = |from, to, text: &str| {
            find_dialect_conversion(from, to)
                .expect("a conversion")
                .rewritten_default(text, None)
        };
        for (mariadb_text, postgresql_text) in [
            ("uuid()", "gen_random_uuid()"),
            ("current_timestamp()", "now()"),
            ("current_timestamp", "now()"),
        ] {
            assert_eq!(
                rewritten(Dialect::Mariadb, Dialect::Postgresql, mariadb_text),
                Some(postgresql_text)
            );
        }
        for (postgresql_text, mariadb_text) in [
            ("gen_random_uuid()", "uuid()"),
            ("now()", "CURRENT_TIMESTAMP"),
        ] {
            assert_eq!(
                rewritten(Dialect::Postgresql, Dialect::Mariadb, postgresql_text),
                Some(mariadb_text)
            );
        }
    }

    // AC: DB-02.4
    #[test]
    fn mysql_name_mariadb_does_not_read_becomes_the_one_it_does() {
        assert_conversions(
            Dialect::Mysql,
            Dialect::Mariadb,
            &[(
                "geomcollection",
                named("geometrycollection", vec![], 0),
                true,
            )],
        );
    }

    #[test]
    fn a_report_serializes_with_the_protocol_names() {
        let report = DialectChangeReport {
            from: Dialect::Postgresql,
            to: Dialect::Mysql,
            columns_without_exact_match: Vec::new(),
        };
        assert_eq!(
            serde_json::to_value(report).expect("a report"),
            json!({ "from": "postgresql", "to": "mysql", "columns_without_exact_match": [] })
        );
    }
}
