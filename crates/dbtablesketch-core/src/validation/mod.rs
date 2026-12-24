//! Schema issues (06-data-model.md, Validation; `validation/` in the TypeScript core): every rule
//! reads the document and reports issues with the ids of the objects involved. Rules never block
//! editing. A new rule is a new type in its severity's file and one line in `VALIDATION_RULES`,
//! never a branch in a growing `match` (AGENTS.md, Architecture).

pub(crate) mod cascade_tree;
mod error_rules;
mod validate_request;
mod warning_rules;

use serde::{Deserialize, Serialize};

use crate::model::{Check, Diagram, Id, Table};

pub use validate_request::VALIDATION_REQUESTS;

/// Whether an issue makes the document inconsistent or is probably a mistake.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Severity {
    /// The document is inconsistent.
    Error,
    /// Valid, but probably a mistake.
    Warning,
}

/// The column a `<name>_id` column most likely points at, for the Issues panel's "Link to" fix.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct SuggestedLink {
    /// The table the link would point at.
    pub table_id: Id,
    /// Its primary key column.
    pub column_id: Id,
}

/// One issue, as the `issues` event and `validate` send it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct Issue {
    /// The rule's code, such as `missing_reference`.
    pub code: String,
    /// A sentence for people.
    pub message: String,
    /// The objects involved, the table first or right after the relationship.
    pub object_ids: Vec<Id>,
    /// Only on `id_column_without_relationship`: the column the fix would link to.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub suggested_link: Option<SuggestedLink>,
}

impl Issue {
    /// An issue without a suggested link.
    pub fn new(code: &str, message: String, object_ids: Vec<Id>) -> Self {
        Self {
            code: code.to_string(),
            message,
            object_ids,
            suggested_link: None,
        }
    }
}

/// The issues of a document, errors first (`IssueList`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct IssueList {
    /// The errors, in rule order.
    pub errors: Vec<Issue>,
    /// The warnings, in rule order.
    pub warnings: Vec<Issue>,
}

/// One validation rule (`ValidationRule`).
pub trait ValidationRule: Sync {
    /// The code of every issue the rule reports.
    fn code(&self) -> &'static str;

    /// Whether the rule reports errors or warnings.
    fn severity(&self) -> Severity;

    /// The issues the rule finds in the document.
    fn check(&self, document: &Diagram) -> Vec<Issue>;
}

/// The rule registry, in the TypeScript core's order: errors, then warnings.
pub static VALIDATION_RULES: &[&dyn ValidationRule] = &[
    &error_rules::MissingReference,
    &error_rules::DuplicateTableName,
    &error_rules::DuplicateColumnName,
    &error_rules::MultiplePrimaryKeys,
    &error_rules::RelationshipColumnCount,
    &error_rules::MultipleCascadePaths,
    &error_rules::EmptyCheck,
    &error_rules::DuplicateCheckName,
    &warning_rules::TableWithoutPrimaryKey,
    &warning_rules::ForeignKeyTypeMismatch,
    &warning_rules::RelationshipTargetNotUnique,
    &warning_rules::OptionalMismatch,
    &warning_rules::IndexNameTooLong,
    &warning_rules::UnknownType,
    &warning_rules::EnumWithoutValues,
    &warning_rules::IdColumnWithoutRelationship,
    &warning_rules::ForeignKeyWithoutIndex,
    &warning_rules::OneToOneNotUnique,
    &warning_rules::CheckUnknownColumn,
];

/// Runs every rule on the document (`validateDocument`).
pub fn validate_document(document: &Diagram) -> IssueList {
    let mut issues = IssueList::default();
    for rule in VALIDATION_RULES {
        let found = rule.check(document);
        match rule.severity() {
            Severity::Error => issues.errors.extend(found),
            Severity::Warning => issues.warnings.extend(found),
        }
    }
    issues
}

/// A case-insensitive name key: databases treat most identifiers that way (`nameKey`).
pub fn name_key(name: &str) -> String {
    name.trim().to_lowercase()
}

/// What messages call a check: by its name when it has one (`checkLabel`).
fn check_label(table: &Table, check: &Check) -> String {
    match check.name.as_deref().map(str::trim) {
        Some(name) if !name.is_empty() => format!("Check {name} of table {}", table.name),
        _ => format!("A check of table {}", table.name),
    }
}

#[cfg(test)]
mod tests;
