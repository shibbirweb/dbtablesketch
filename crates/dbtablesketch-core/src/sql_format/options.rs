//! The options of `sql.format` (TL-01.2), each with a default. They are read in every build, so
//! `core.wasm` refuses a wrong one before `import.wasm` formats.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::protocol::{CoreFailure, ErrorCode};

/// The widest bracketed expression that can be asked to stay on one line.
pub const LARGEST_WIDTH: u32 = 1000;

/// The most blank lines between two statements.
pub const MOST_BLANK_LINES: u32 = 5;

/// How the formatted SQL looks. A field left out has its default.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export, optional_fields))]
#[serde(deny_unknown_fields, default)]
pub struct SqlFormatOptions {
    /// One step of indentation; two spaces by default.
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatIndent>"))]
    pub indent: SqlFormatIndent,
    /// Where a clause's keyword and content go; `standard` by default.
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatStyle>"))]
    pub style: SqlFormatStyle,
    /// The case of keywords; as written by default, like the three below.
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatCase>"))]
    pub keyword_case: SqlFormatCase,
    /// The case of data types.
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatCase>"))]
    pub type_case: SqlFormatCase,
    /// The case of function names.
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatCase>"))]
    pub function_case: SqlFormatCase,
    /// The case of names that are not quoted.
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatCase>"))]
    pub identifier_case: SqlFormatCase,
    /// Whether `AND` and `OR` stand before or after the line break; `after` by default.
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatLogicalOperators>"))]
    pub logical_operators: SqlFormatLogicalOperators,
    /// The longest bracketed expression kept on one line, in characters with its brackets, from 0
    /// to 1000; 50 by default.
    #[cfg_attr(feature = "typescript", ts(as = "Option<u32>"))]
    pub width: u32,
    /// The blank lines between two statements, from 0 to 5; 1 by default.
    #[cfg_attr(feature = "typescript", ts(as = "Option<u32>"))]
    pub blank_lines: u32,
    /// Whether operators such as `=` and `+` have a space on both sides; true by default.
    #[cfg_attr(feature = "typescript", ts(as = "Option<bool>"))]
    pub spaces_around_operators: bool,
    /// Where a statement's semicolon stands; `same_line` by default.
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatSemicolon>"))]
    pub semicolon: SqlFormatSemicolon,
}

impl Default for SqlFormatOptions {
    fn default() -> Self {
        Self {
            indent: SqlFormatIndent::TwoSpaces,
            style: SqlFormatStyle::Standard,
            keyword_case: SqlFormatCase::AsWritten,
            type_case: SqlFormatCase::AsWritten,
            function_case: SqlFormatCase::AsWritten,
            identifier_case: SqlFormatCase::AsWritten,
            logical_operators: SqlFormatLogicalOperators::After,
            width: 50,
            blank_lines: 1,
            spaces_around_operators: true,
            semicolon: SqlFormatSemicolon::SameLine,
        }
    }
}

impl SqlFormatOptions {
    /// Reads a request's `options`; none are the defaults. An unknown option or value is
    /// `invalid_request`.
    pub fn read(options: Option<&Value>) -> Result<Self, CoreFailure> {
        let Some(options) = options else {
            return Ok(Self::default());
        };
        let refused = |problem: String| {
            CoreFailure::new(ErrorCode::InvalidRequest, format!("options: {problem}"))
        };
        if !options.is_object() {
            return Err(refused("must be an object".to_string()));
        }
        let read = Self::deserialize(options).map_err(|error| refused(error.to_string()))?;
        if read.width > LARGEST_WIDTH {
            return Err(refused(format!("width must be from 0 to {LARGEST_WIDTH}")));
        }
        if read.blank_lines > MOST_BLANK_LINES {
            return Err(refused(format!(
                "blank_lines must be from 0 to {MOST_BLANK_LINES}"
            )));
        }
        Ok(read)
    }
}

/// One step of indentation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub enum SqlFormatIndent {
    /// Two spaces.
    #[serde(rename = "2")]
    TwoSpaces,
    /// Four spaces.
    #[serde(rename = "4")]
    FourSpaces,
    /// Eight spaces.
    #[serde(rename = "8")]
    EightSpaces,
    /// A tab.
    #[serde(rename = "tab")]
    Tab,
}

/// Where a clause's keyword and content go.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SqlFormatStyle {
    /// The keyword on a line of its own, its content indented below it.
    Standard,
    /// The keywords in a column of their own, their content beside them.
    Tabular,
}

/// The case of a kind of word.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SqlFormatCase {
    /// Left as it is.
    AsWritten,
    /// Capital letters.
    Upper,
    /// Small letters.
    Lower,
}

/// Where `AND` and `OR` stand at a line break.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SqlFormatLogicalOperators {
    /// Before the line break, at the end of a line.
    Before,
    /// After the line break, at the start of a line.
    After,
}

/// Where a statement's semicolon stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SqlFormatSemicolon {
    /// At the end of the statement's last line.
    SameLine,
    /// On a line of its own.
    OwnLine,
}
