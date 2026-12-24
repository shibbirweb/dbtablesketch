//! Changing a diagram's dialect (DB-14; `dialect-conversion/` in the TypeScript core): the
//! registry of conversions between dialects and the `dialect.change` conversion itself.

mod change_dialect;
mod conversions;
pub(crate) mod values_check;

pub use change_dialect::{
    ColumnWithoutExactMatch, ConvertedType, DialectChangeReport, change_dialect,
    convert_named_type, converted_default,
};
pub use conversions::{
    DIALECT_CONVERSIONS, DIALECTS_WITH_NAMED_ENUMS, DialectConversion, MappedParams, StandInType,
    TypeLimit, TypeMapping, ValuesAsChecks, find_dialect_conversion,
};

#[cfg(test)]
mod enum_defaults_tests;
#[cfg(test)]
mod sqlite_tests;
#[cfg(test)]
mod sqlserver_tests;
