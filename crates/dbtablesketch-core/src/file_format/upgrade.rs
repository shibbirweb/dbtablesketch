//! Applies upgrade steps in version order (CR-06.2), as `packages/file-format/src/upgrade.ts`.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;

/// One change of the file format: takes a document from [`UpgradeStep::source_version`] to the
/// next version. Each step is a type of its own, listed in the registry
/// ([`super::SHIPPED_UPGRADE_STEPS`]).
pub trait UpgradeStep: Sync {
    /// The version this step reads; it writes `source_version + 1`.
    fn source_version(&self) -> u32;

    /// What changed in the format, for the changelog and the tests.
    fn summary(&self) -> &str;

    /// Pure: the upgraded document. It gets a private copy, so it may change it in place.
    fn upgrade(&self, document: Value) -> Value;
}

/// An upgrade that stopped because no step reads this version.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MissingUpgradeStep {
    /// The version no step upgrades from.
    pub from_version: u64,
}

/// Problems with a set of steps: two steps for one version.
pub fn upgrade_step_problems(steps: &[&dyn UpgradeStep]) -> Vec<String> {
    let mut problems = Vec::new();
    let mut seen_versions = BTreeSet::new();
    for step in steps {
        if !seen_versions.insert(step.source_version()) {
            problems.push(format!(
                "Two steps upgrade from version {}",
                step.source_version()
            ));
        }
    }
    problems
}

/// The `format_version` of a parsed file, when it is a whole number of 0 or more (as the
/// TypeScript reader accepts it, so `5.0` counts as 5).
pub(super) fn format_version_of(document: &Value) -> Option<u64> {
    let version = document.get("format_version")?;
    if let Some(whole_number) = version.as_u64() {
        return Some(whole_number);
    }
    let number = version.as_f64()?;
    let is_whole = number >= 0.0 && number.fract() == 0.0 && number <= u64::MAX as f64;
    is_whole.then_some(number as u64)
}

/// Upgrades a copy of `document` from its `format_version` to `target_version`, one step per
/// version, in version order whatever the order of `steps`. Fails when a step is missing. A
/// document without a whole `format_version` comes back as it is, as in the TypeScript upgrade.
///
/// # Panics
///
/// When two steps upgrade from the same version ([`upgrade_step_problems`]): the list of steps
/// is the program's own, not the file's, so this is a bug in the caller.
pub fn upgrade_document(
    document: &Value,
    target_version: u32,
    steps: &[&dyn UpgradeStep],
) -> Result<Value, MissingUpgradeStep> {
    let problems = upgrade_step_problems(steps);
    assert!(
        problems.is_empty(),
        "Invalid upgrade steps: {}",
        problems.join("; ")
    );
    let step_by_version: BTreeMap<u64, &dyn UpgradeStep> = steps
        .iter()
        .map(|step| (u64::from(step.source_version()), *step))
        .collect();
    let mut upgraded = document.clone();
    let Some(mut version) = format_version_of(&upgraded) else {
        return Ok(upgraded);
    };
    while version < u64::from(target_version) {
        let Some(step) = step_by_version.get(&version) else {
            return Err(MissingUpgradeStep {
                from_version: version,
            });
        };
        upgraded = step.upgrade(upgraded);
        version += 1;
        if let Some(fields) = upgraded.as_object_mut() {
            fields.insert("format_version".to_owned(), Value::from(version));
        }
    }
    Ok(upgraded)
}
