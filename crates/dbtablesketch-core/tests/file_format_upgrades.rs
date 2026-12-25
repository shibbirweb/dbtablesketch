//! Older diagram files are upgraded on open by ordered steps (CR-03.2), with the outcomes of the
//! TypeScript reader's CR-06.2 tests (`packages/file-format/src/file-format.test.ts`).

mod common;

use common::{fixture_bytes, fixture_names, fixture_text};
use dbtablesketch_core::file_format::{
    CURRENT_FORMAT_VERSION, FileProblemCode, MissingUpgradeStep, SHIPPED_UPGRADE_STEPS,
    UpgradeStep, read_document, read_document_with_upgrade_steps, upgrade_document,
    upgrade_step_problems, write_document,
};
use dbtablesketch_core::model::CodeRelationships;
use serde_json::{Value, json};

/// The format version 0 that never shipped (`fixtures/README.md`, The synthetic version 0): a
/// relationship's `kind` was called `cardinality`, and `settings.relationship_style` and
/// `layout.relationships` did not exist.
struct SyntheticStepFromVersion0;

impl UpgradeStep for SyntheticStepFromVersion0 {
    fn source_version(&self) -> u32 {
        0
    }

    fn summary(&self) -> &str {
        "Rename relationship cardinality to kind; add relationship_style and layout.relationships"
    }

    fn upgrade(&self, mut document: Value) -> Value {
        document["settings"]["relationship_style"] = json!("labels");
        document["layout"]["relationships"] = json!({});
        if let Some(relationships) = document["schema"]["relationships"].as_array_mut() {
            for relationship in relationships {
                if let Some(fields) = relationship.as_object_mut()
                    && let Some(cardinality) = fields.remove("cardinality")
                {
                    fields.insert("kind".to_owned(), cardinality);
                }
            }
        }
        document
    }
}

/// A step that changes nothing, so the document it gives misses version 1's fields.
struct UnchangingStep {
    from_version: u32,
}

impl UpgradeStep for UnchangingStep {
    fn source_version(&self) -> u32 {
        self.from_version
    }

    fn summary(&self) -> &str {
        "changes nothing"
    }

    fn upgrade(&self, document: Value) -> Value {
        document
    }
}

/// A step that records its version in `steps_run`, to show the order steps run in.
struct RecordingStep {
    from_version: u32,
}

impl UpgradeStep for RecordingStep {
    fn source_version(&self) -> u32 {
        self.from_version
    }

    fn summary(&self) -> &str {
        "records the version it upgrades from"
    }

    fn upgrade(&self, mut document: Value) -> Value {
        let steps_run = document
            .as_object_mut()
            .expect("the document is an object")
            .entry("steps_run")
            .or_insert_with(|| json!([]));
        steps_run
            .as_array_mut()
            .expect("steps_run is a list")
            .push(json!(self.from_version));
        document
    }
}

fn steps_with_synthetic_version_0() -> Vec<&'static dyn UpgradeStep> {
    let mut steps: Vec<&'static dyn UpgradeStep> = vec![&SyntheticStepFromVersion0];
    steps.extend_from_slice(SHIPPED_UPGRADE_STEPS);
    steps
}

// AC: CR-03.2
#[test]
fn every_upgrade_fixture_is_upgraded_to_the_current_version() {
    let names = fixture_names("upgrade");
    assert_eq!(
        names,
        [
            "blog-version-0.dbts.json",
            "blog-version-1.dbts.json",
            "blog-version-2.dbts.json",
            "blog-version-3.dbts.json",
            "blog-version-4.dbts.json",
            "blog-version-5.dbts.json",
            "blog-version-6.dbts.json",
            "blog-version-7.dbts.json",
        ]
    );
    let blog_text = fixture_text("valid", "blog.dbts.json");
    let steps = steps_with_synthetic_version_0();
    for (version, name) in names.iter().enumerate() {
        let read_result = read_document_with_upgrade_steps(&fixture_bytes("upgrade", name), &steps)
            .unwrap_or_else(|problem| panic!("{name} reads: {problem}"));
        assert!(!read_result.is_read_only, "{name} can be edited");
        assert_eq!(read_result.upgraded_from, Some(version as u32), "{name}");
        assert_eq!(
            read_result.diagram.format_version, CURRENT_FORMAT_VERSION,
            "{name}"
        );
        assert_eq!(
            read_result.warnings,
            [format!(
                "The diagram was saved in file format version {version}; it was upgraded to version {CURRENT_FORMAT_VERSION} and will be saved in that version."
            )],
            "{name}"
        );
        assert_eq!(
            write_document(&read_result.diagram),
            blog_text,
            "{name} upgraded writes valid/blog.dbts.json byte for byte"
        );
    }
}

// AC: CR-03.2
#[test]
fn the_shipped_steps_upgrade_from_version_1_on_without_a_test_step() {
    for version in 1..=7 {
        let name = format!("blog-version-{version}.dbts.json");
        let read_result = read_document(&fixture_bytes("upgrade", &name))
            .unwrap_or_else(|problem| panic!("{name} reads: {problem}"));
        assert_eq!(read_result.upgraded_from, Some(version), "{name}");
    }
    let version_2 = read_document(&fixture_bytes("upgrade", "blog-version-2.dbts.json")).unwrap();
    let locked: Vec<bool> = version_2
        .diagram
        .layout
        .tables
        .values()
        .map(|table_layout| table_layout.locked)
        .collect();
    assert_eq!(locked, [false, false], "every table unlocked (TB-14.1)");
    let version_3 = read_document(&fixture_bytes("upgrade", "blog-version-3.dbts.json")).unwrap();
    assert!(
        version_3
            .diagram
            .layout
            .relationships
            .values()
            .all(|relationship_layout| relationship_layout.route.is_none()),
        "no line shaped by hand (RL-12.4)"
    );
}

// AC: DM-03.5
#[test]
fn a_version_5_document_upgrades_with_autosave_on_every_20_seconds() {
    let version_5_text = fixture_text("upgrade", "blog-version-5.dbts.json");
    let version_5: Value = serde_json::from_str(&version_5_text).unwrap();
    assert_eq!(version_5["settings"]["autosave_seconds"], Value::Null);
    let read_result = read_document(version_5_text.as_bytes())
        .unwrap_or_else(|problem| panic!("blog-version-5 reads: {problem}"));
    assert!(!read_result.is_read_only);
    assert_eq!(read_result.upgraded_from, Some(5));
    assert_eq!(read_result.diagram.format_version, CURRENT_FORMAT_VERSION);
    assert_eq!(read_result.diagram.settings.autosave_seconds, Some(20.0));
    assert_eq!(
        read_result.warnings,
        [
            "The diagram was saved in file format version 5; it was upgraded to version 8 and will be saved in that version."
        ]
    );
    assert_eq!(
        write_document(&read_result.diagram),
        fixture_text("valid", "blog.dbts.json")
    );
}

// AC: DM-03.5
#[test]
fn a_version_5_document_keeps_its_autosave_interval_when_it_upgrades() {
    let mut version_5: Value =
        serde_json::from_str(&fixture_text("upgrade", "blog-version-5.dbts.json")).unwrap();
    version_5["settings"]["autosave_seconds"] = json!(60);
    let read_result = read_document(version_5.to_string().as_bytes())
        .unwrap_or_else(|problem| panic!("version 5 with 60 seconds reads: {problem}"));
    assert_eq!(read_result.upgraded_from, Some(5));
    assert_eq!(read_result.diagram.settings.autosave_seconds, Some(60.0));
}

// AC: DM-03.5
#[test]
fn a_current_documents_null_autosave_stays_null_autosave_off() {
    let empty_text = fixture_text("valid", "empty.dbts.json");
    let read_result = read_document(empty_text.as_bytes())
        .unwrap_or_else(|problem| panic!("empty reads: {problem}"));
    assert_eq!(read_result.upgraded_from, None);
    assert_eq!(read_result.diagram.format_version, CURRENT_FORMAT_VERSION);
    assert_eq!(read_result.diagram.settings.autosave_seconds, None);
    assert_eq!(write_document(&read_result.diagram), empty_text);
}

// AC: CM-03.7
#[test]
fn a_version_6_document_upgrades_without_a_code_mode_text() {
    let version_6_text = fixture_text("upgrade", "blog-version-6.dbts.json");
    assert!(!version_6_text.contains("dbml_text"));
    let read_result = read_document(version_6_text.as_bytes())
        .unwrap_or_else(|problem| panic!("blog-version-6 reads: {problem}"));
    assert!(!read_result.is_read_only);
    assert_eq!(read_result.upgraded_from, Some(6));
    assert_eq!(read_result.diagram.format_version, CURRENT_FORMAT_VERSION);
    assert_eq!(read_result.diagram.dbml_text, None);
    assert_eq!(
        write_document(&read_result.diagram),
        fixture_text("valid", "blog.dbts.json")
    );
}

// AC: CM-13.1
#[test]
fn a_version_7_document_upgrades_to_version_8_with_separate_relationships_in_code() {
    let version_7_text = fixture_text("upgrade", "blog-version-7.dbts.json");
    assert!(!version_7_text.contains("code_relationships"));
    let read_result = read_document(version_7_text.as_bytes())
        .unwrap_or_else(|problem| panic!("blog-version-7 reads: {problem}"));
    assert!(!read_result.is_read_only);
    assert_eq!(read_result.upgraded_from, Some(7));
    assert_eq!(read_result.diagram.format_version, 8);
    assert_eq!(
        read_result.diagram.settings.code_relationships,
        CodeRelationships::Separate
    );
    assert_eq!(
        write_document(&read_result.diagram),
        fixture_text("valid", "blog.dbts.json")
    );
}

// AC: CR-03.2
#[test]
fn the_steps_run_in_version_order_whatever_order_they_are_listed_in() {
    let steps: [&dyn UpgradeStep; 4] = [
        &RecordingStep { from_version: 2 },
        &RecordingStep { from_version: 0 },
        &RecordingStep { from_version: 3 },
        &RecordingStep { from_version: 1 },
    ];
    assert_eq!(
        upgrade_document(&json!({ "format_version": 0 }), 4, &steps),
        Ok(json!({ "format_version": 4, "steps_run": [0, 1, 2, 3] }))
    );
    assert_eq!(
        upgrade_document(&json!({ "format_version": 1 }), 4, &steps),
        Ok(json!({ "format_version": 4, "steps_run": [1, 2, 3] }))
    );
}

// AC: CR-03.2
#[test]
fn a_missing_step_stops_the_open_instead_of_guessing() {
    let version_0 = fixture_bytes("upgrade", "blog-version-0.dbts.json");
    let problem = read_document_with_upgrade_steps(&version_0, &[]).unwrap_err();
    assert_eq!(problem.code, FileProblemCode::MissingUpgrade);
    assert_eq!(
        problem.message,
        "The diagram uses file format version 0, which this app cannot upgrade (no step from version 0)."
    );
    assert_eq!(
        read_document(&version_0).unwrap_err().code,
        FileProblemCode::MissingUpgrade,
        "the shipped steps start at version 1"
    );
    assert_eq!(
        upgrade_document(
            &json!({ "format_version": 0 }),
            2,
            &[&UnchangingStep { from_version: 0 }]
        ),
        Err(MissingUpgradeStep { from_version: 1 })
    );
}

// AC: CR-03.2
#[test]
fn an_upgrade_leaves_the_callers_document_unchanged() {
    let document: Value =
        serde_json::from_str(&fixture_text("upgrade", "blog-version-0.dbts.json")).unwrap();
    let before = document.clone();
    let upgraded = upgrade_document(&document, 1, &[&SyntheticStepFromVersion0]).unwrap();
    assert_eq!(document, before);
    assert_ne!(upgraded, before);
}

// AC: CR-03.2
#[test]
fn an_upgrade_that_produces_a_broken_document_is_refused() {
    let mut steps: Vec<&dyn UpgradeStep> = vec![&UnchangingStep { from_version: 0 }];
    steps.extend_from_slice(SHIPPED_UPGRADE_STEPS);
    let problem = read_document_with_upgrade_steps(
        &fixture_bytes("upgrade", "blog-version-0.dbts.json"),
        &steps,
    )
    .unwrap_err();
    assert_eq!(problem.code, FileProblemCode::InvalidDocument);
    assert!(
        problem
            .details
            .contains(&"/settings: must have required property 'relationship_style'".to_owned()),
        "{:?}",
        problem.details
    );
}

// AC: CR-03.2
#[test]
fn the_shipped_steps_form_one_chain_up_to_the_current_version() {
    assert_eq!(
        upgrade_step_problems(SHIPPED_UPGRADE_STEPS),
        Vec::<String>::new()
    );
    let mut versions: Vec<u32> = SHIPPED_UPGRADE_STEPS
        .iter()
        .map(|step| step.source_version())
        .collect();
    versions.sort_unstable();
    let first_version = CURRENT_FORMAT_VERSION - versions.len() as u32;
    let expected_versions: Vec<u32> = (first_version..CURRENT_FORMAT_VERSION).collect();
    assert_eq!(versions, expected_versions);
    assert!(
        SHIPPED_UPGRADE_STEPS
            .iter()
            .all(|step| !step.summary().is_empty()),
        "every step says what changed"
    );
    assert_eq!(
        upgrade_step_problems(&[&SyntheticStepFromVersion0, &SyntheticStepFromVersion0]),
        ["Two steps upgrade from version 0"]
    );
}

// AC: CR-03.2
#[test]
#[should_panic(expected = "Invalid upgrade steps: Two steps upgrade from version 0")]
fn two_steps_for_one_version_are_a_bug_in_the_caller() {
    let _ = upgrade_document(
        &json!({ "format_version": 0 }),
        1,
        &[&SyntheticStepFromVersion0, &SyntheticStepFromVersion0],
    );
}
