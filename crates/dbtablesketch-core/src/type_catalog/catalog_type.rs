//! One catalog entry and small builders for it (`catalog-type.ts` in the TypeScript core), so
//! each dialect's list reads as one line per type. Each serializes as `catalog.get` writes it:
//! the TypeScript field order, and `is_listed` only when it is false.

use serde::Serialize;

/// What kind of value a type holds (`TypeFamily`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum TypeFamily {
    /// Whole numbers.
    Integer,
    /// Exact numbers with fixed digits.
    Decimal,
    /// Floating point numbers.
    Float,
    /// Text with a length limit.
    String,
    /// Long text.
    Text,
    /// Bytes.
    Binary,
    /// True or false.
    Boolean,
    /// Dates, times and spans.
    DateTime,
    /// JSON documents.
    Json,
    /// Universally unique ids.
    Uuid,
    /// One value from a list.
    Enum,
    /// Any values from a list.
    Set,
    /// Shapes.
    Spatial,
    /// Network addresses.
    Network,
    /// Anything else.
    Other,
}

/// A column setting a type accepts (`TypeAttribute`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum TypeAttribute {
    /// `unsigned`.
    Unsigned,
    /// `auto_increment`.
    AutoIncrement,
    /// An identity column.
    Identity,
    /// Array brackets.
    Array,
    /// Values kept on the column.
    Values,
}

/// A type parameter; `default` is filled in when the type is picked without one (CO-18.1).
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct TypeParam {
    /// The parameter's name, such as `length`.
    pub name: &'static str,
    /// Whether the type needs it.
    pub required: bool,
    /// The value used when none is given; `None` when there is no default.
    pub default: Option<f64>,
    /// Words the parameter takes in place of a number, in lower case (`max` in SQL Server's
    /// `nvarchar(max)`, DB-15.2). Written only when there are any.
    #[serde(skip_serializing_if = "<[&str]>::is_empty")]
    #[cfg_attr(feature = "typescript", ts(optional, type = "Array<string>"))]
    pub words: &'static [&'static str],
}

/// One type of a dialect's catalog (`CatalogType`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct CatalogType {
    /// The name the core stores and exports: `varchar`, `bigint`, `double precision`.
    pub name: &'static str,
    /// Other names for the same type; typing one finds it (`int8` finds `bigint`).
    pub aliases: &'static [&'static str],
    /// The type's parameters.
    pub params: &'static [TypeParam],
    /// What kind of value the type holds.
    pub family: TypeFamily,
    /// The column settings the type accepts.
    pub supports: &'static [TypeAttribute],
    /// A short English description for the picker.
    pub description: &'static str,
    /// False for a search only type: the picker shows it only when typed text matches it.
    /// Written only when false, as the TypeScript core leaves it out for a listed type.
    #[serde(skip_serializing_if = "is_listed_type")]
    #[cfg_attr(feature = "typescript", ts(optional, type = "boolean"))]
    pub is_listed: bool,
}

/// Whether `is_listed` says the type is listed, so it is left out of the JSON.
fn is_listed_type(is_listed: &bool) -> bool {
    *is_listed
}

impl CatalogType {
    /// A listed type with no aliases, parameters or attributes (`catalogType`).
    pub const fn new(name: &'static str, family: TypeFamily, description: &'static str) -> Self {
        Self {
            name,
            aliases: &[],
            params: &[],
            family,
            supports: &[],
            description,
            is_listed: true,
        }
    }

    /// A search only type (`searchOnlyType`).
    pub const fn search_only(
        name: &'static str,
        family: TypeFamily,
        description: &'static str,
    ) -> Self {
        Self {
            is_listed: false,
            ..Self::new(name, family, description)
        }
    }

    /// The type with these aliases.
    pub const fn aliases(self, aliases: &'static [&'static str]) -> Self {
        Self { aliases, ..self }
    }

    /// The type with these parameters.
    pub const fn params(self, params: &'static [TypeParam]) -> Self {
        Self { params, ..self }
    }

    /// The type with these attributes.
    pub const fn supports(self, supports: &'static [TypeAttribute]) -> Self {
        Self { supports, ..self }
    }

    /// Whether the type accepts the attribute.
    pub fn is_supported(&self, attribute: TypeAttribute) -> bool {
        self.supports.contains(&attribute)
    }
}

/// One optional length parameter with its default (`varchar(255)`, `char(1)`, CO-18.1).
pub const fn length(default_length: f64) -> TypeParam {
    TypeParam {
        name: "length",
        required: false,
        default: Some(default_length),
        words: &[],
    }
}

/// A length parameter the type needs.
pub const fn required_length(default_length: f64) -> TypeParam {
    TypeParam {
        required: true,
        ..length(default_length)
    }
}

/// A length parameter without a default (`varbit` without one has no limit).
pub const NO_DEFAULT_LENGTH: TypeParam = TypeParam {
    name: "length",
    required: false,
    default: None,
    words: &[],
};

/// A length that may also be the word `max` (SQL Server's `nvarchar(max)`, DB-15.2).
pub const fn length_or_max(default_length: f64) -> TypeParam {
    TypeParam {
        words: &["max"],
        ..length(default_length)
    }
}

/// A precision without a default (`datetime2` without one has the most digits).
pub const NO_DEFAULT_PRECISION: TypeParam = TypeParam {
    name: "precision",
    ..NO_DEFAULT_LENGTH
};

/// Precision and scale with their defaults (`decimal(10,2)`).
pub const fn precision_and_scale(precision: f64, scale: f64) -> [TypeParam; 2] {
    [
        TypeParam {
            name: "precision",
            required: false,
            default: Some(precision),
            words: &[],
        },
        TypeParam {
            name: "scale",
            required: false,
            default: Some(scale),
            words: &[],
        },
    ]
}
