//! Where an import goes (CV-06). The cases are shared
//! (`packages/core-protocol/fixtures/import-placement/cases.json`) with the TypeScript core's test
//! (`import/import-placement.test.ts`), which describes the file and writes the positions.

use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::time::Instant;

use serde_json::{Value, json};

use super::links_to_diagram_tests::Canvas;
use crate::geometry::{IndexEntries, IndexEntry, ViewOptions};
use crate::model::Diagram;
use crate::tools::tidy_layout::javascript_round;

const PLACEMENT_CASES: &str =
    include_str!("../../../../packages/core-protocol/fixtures/import-placement/cases.json");
const GAP: f64 = 80.0;

fn text_of(value: &Value) -> &str {
    value.as_str().expect("a text")
}

fn import_text(source: &Value) -> String {
    if let Some(file) = source.get("file") {
        let files =
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packages/file-format/fixtures");
        return fs::read_to_string(files.join(text_of(file))).expect("a diagram file fixture");
    }
    if let Some(lines) = source.get("sql") {
        let lines: Vec<&str> = lines
            .as_array()
            .expect("SQL lines")
            .iter()
            .map(text_of)
            .collect();
        return lines.join("\n");
    }
    let table_count = source["table_count"].as_u64().expect("a table count");
    let statements: Vec<String> = (0..table_count)
        .map(|number| {
            text_of(&source["sql_of_each_table"])
                .replace("{number}", &number.to_string())
                .replace("{parent}", &(number / 3).to_string())
        })
        .collect();
    statements.join("\n")
}

fn start_canvas(operations: &Value, view: ViewOptions) -> Canvas {
    let mut canvas = Canvas::without_diagram();
    canvas.call("new", json!({ "name": "Shop", "dialect": "postgresql" }));
    if operations != &json!([]) {
        canvas.call(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": operations }),
        );
    }
    canvas.call("view.set", json!({ "show_comments": view.show_comments }));
    canvas
}

/// Every table, group and note as the canvas draws it.
fn drawn_objects(diagram: &Diagram, view: ViewOptions) -> Vec<IndexEntry> {
    let entries = IndexEntries::new(diagram, view);
    let schema = &diagram.schema;
    let table_ids = schema.tables.iter().map(|table| &table.id);
    let group_ids = schema.groups.iter().map(|group| &group.id);
    let note_ids = schema.notes.iter().map(|note| &note.id);
    table_ids
        .chain(group_ids)
        .chain(note_ids)
        .map(|id| entries.entry_for(id).expect("an object"))
        .collect()
}

/// An entry's left, top, right and bottom.
fn edges_of(entry: &IndexEntry) -> [f64; 4] {
    [entry.x, entry.y, entry.x + entry.w, entry.y + entry.h]
}

fn around<'entry>(entries: impl IntoIterator<Item = &'entry IndexEntry>) -> [f64; 4] {
    let edges = entries.into_iter().map(edges_of);
    edges
        .reduce(|around, next| {
            [
                around[0].min(next[0]),
                around[1].min(next[1]),
                around[2].max(next[2]),
                around[3].max(next[3]),
            ]
        })
        .expect("an object")
}

fn overlaps(first: [f64; 4], second: [f64; 4]) -> bool {
    first[0] < second[2] && second[0] < first[2] && first[1] < second[3] && second[1] < first[3]
}

/// Checks the block's place against the side the case names, with the space of D13.
fn expect_side(placement_case: &Value, block: [f64; 4], beside: [f64; 4], step: f64) {
    let title = &placement_case["title"];
    let side = text_of(&placement_case["side"]);
    let (space, level_difference) = match side {
        "right" | "diagram" => (block[0] - beside[2], block[1] - beside[1]),
        "below" => (block[1] - beside[3], block[0] - beside[0]),
        "left" => (beside[0] - block[2], block[1] - beside[1]),
        "above" => (beside[1] - block[3], block[0] - beside[0]),
        _ => panic!("{title}: an unknown side {side}"),
    };
    assert!((GAP..GAP + step).contains(&space), "{title}: {space}");
    assert!(level_difference.abs() <= step / 2.0, "{title}");
}

/// Runs a case: the side, the positions, no overlap, the grid; then undo and redo.
fn run_case(placement_case: &Value) {
    let title = &placement_case["title"];
    let view = ViewOptions {
        show_comments: placement_case["show_comments"] == json!(true),
    };
    let mut canvas = start_canvas(&placement_case["canvas"], view);
    let before = canvas.diagram();
    let content_before = canvas.content();
    let source = &placement_case["import"];
    let is_our_own_file = source.get("file").is_some();
    let parsed = canvas.call(
        "import.parse",
        json!({
            "bytes": { "$bytes": import_text(source).as_bytes() },
            "format": if is_our_own_file { "dbtablesketch" } else { "sql" },
        }),
    );
    canvas.call(
        "import.apply",
        json!({
            "import_id": parsed["import_id"],
            "on_conflict": placement_case["on_conflict"],
            "snap_step": placement_case["snap_step"],
        }),
    );
    let after = canvas.diagram();
    let canvas_ids: HashSet<String> = drawn_objects(&before, view)
        .into_iter()
        .map(|entry| entry.id)
        .collect();
    let (staying, imported): (Vec<IndexEntry>, Vec<IndexEntry>) = drawn_objects(&after, view)
        .into_iter()
        .partition(|entry| canvas_ids.contains(&entry.id));

    let positions: Vec<String> = imported
        .iter()
        .map(|entry| format!("{} at {},{}", entry.name, entry.x, entry.y))
        .collect();
    assert_eq!(json!(positions), placement_case["positions"], "{title}");

    let step = placement_case["snap_step"].as_f64().unwrap_or(1.0);
    let block = around(&imported);
    match text_of(&placement_case["side"]) {
        "empty" => {
            let start = javascript_round(GAP / step) * step;
            assert_eq!([block[0], block[1]], [start, start], "{title}");
        }
        side => {
            let linked = placement_case["linked"].as_array().expect("table names");
            let beside = staying
                .iter()
                .filter(|entry| side == "diagram" || linked.contains(&json!(entry.name)));
            expect_side(placement_case, block, around(beside), step);
        }
    }
    for entry in &staying {
        assert!(!overlaps(block, edges_of(entry)), "{title}: {}", entry.name);
    }
    if !is_our_own_file {
        for (index, entry) in imported.iter().enumerate() {
            assert_eq!((entry.x % step, entry.y % step), (0.0, 0.0), "{title}");
            let is_over_another = imported[index + 1..]
                .iter()
                .any(|other| overlaps(edges_of(entry), edges_of(other)));
            assert!(!is_over_another, "{title}: {}", entry.name);
        }
    }

    let content = canvas.content();
    canvas.call("undo", json!({}));
    assert_eq!(canvas.content(), content_before, "undo: {title}");
    canvas.call("redo", json!({}));
    assert_eq!(canvas.content(), content, "redo: {title}");
}

fn run_cases(criterion: &str) {
    let every_case: Value = serde_json::from_str(PLACEMENT_CASES).expect("the shared cases");
    let cases = every_case[criterion].as_array().expect("cases");
    assert!(!cases.is_empty());
    for placement_case in cases {
        run_case(placement_case);
    }
}

const SHOP_SQL: &str = "
CREATE TABLE users (id int PRIMARY KEY, name text);
CREATE TABLE orders (id int PRIMARY KEY, user_id int REFERENCES users (id), total int);
CREATE TABLE order_items (id int PRIMARY KEY, order_id int REFERENCES orders (id));
CREATE TABLE sessions (id int PRIMARY KEY, user_id int REFERENCES users (id));
";

fn parse_sql(canvas: &mut Canvas, sql: &str) -> Value {
    canvas.call(
        "import.parse",
        json!({ "bytes": { "$bytes": sql.as_bytes() }, "format": "sql" }),
    )
}

/// The left edges of the shop's four tables, in the order of the SQL.
fn left_edges(diagram: &Diagram) -> Vec<f64> {
    let tables = diagram.schema.tables.iter();
    tables
        .map(|table| diagram.layout.tables[&table.id].x)
        .collect()
}

// AC: CV-06.1
#[test]
fn an_import_that_links_to_tables_goes_beside_them_on_the_first_free_side() {
    run_cases("CV-06.1");
}

// AC: CV-06.1
#[test]
fn a_position_in_the_request_wins_and_a_snap_step_of_0_is_refused() {
    let mut canvas = start_canvas(&json!([]), ViewOptions::default());
    let parsed = parse_sql(&mut canvas, SHOP_SQL);
    let mut payload = json!({
        "import_id": parsed["import_id"], "on_conflict": "keep_both", "snap_step": 0,
    });
    let refused = canvas.respond("import.apply", payload.clone());
    assert_eq!(
        refused["error"]["message"],
        json!("snap_step must be a number above 0 or null")
    );
    payload["snap_step"] = json!(12);
    payload["position"] = json!({ "x": 1000, "y": 505 });
    canvas.call("import.apply", payload);
    let block = around(&drawn_objects(&canvas.diagram(), ViewOptions::default()));
    assert_eq!([block[0], block[1]], [1000.0, 505.0]);
}

// AC: CV-06.2
#[test]
fn an_import_without_links_goes_right_of_the_diagram_and_into_an_empty_one_near_the_origin() {
    run_cases("CV-06.2");
}

// AC: CV-06.2
#[test]
fn reset_all_positions_right_after_an_import_into_an_empty_diagram_moves_nothing() {
    for snap_step in [json!(12), Value::Null] {
        let mut canvas = start_canvas(&json!([]), ViewOptions::default());
        let parsed = parse_sql(&mut canvas, SHOP_SQL);
        canvas.call(
            "import.apply",
            json!({
                "import_id": parsed["import_id"],
                "on_conflict": "keep_both",
                "snap_step": snap_step,
            }),
        );
        let layout = canvas.diagram().layout;
        canvas.call(
            "layout.auto",
            json!({ "scope": "all", "label": "Reset", "snap_step": snap_step }),
        );
        assert_eq!(canvas.diagram().layout, layout);
    }
}

// AC: CV-06.3
#[test]
fn imported_tables_are_laid_out_by_relationships_on_the_grid_over_nothing() {
    run_cases("CV-06.3");
}

// AC: CV-06.3
#[test]
fn open_of_sql_lays_the_new_diagram_out_by_relationships() {
    let mut canvas = Canvas::without_diagram();
    canvas.call(
        "open",
        json!({ "bytes": { "$bytes": SHOP_SQL.as_bytes() }, "format": "sql" }),
    );
    let lefts = left_edges(&canvas.diagram());
    assert_eq!(lefts[0], 80.0);
    assert!(lefts[1] > lefts[0]);
    assert!(lefts[2] > lefts[1]);
    assert_eq!(lefts[3], lefts[1]);
}

/// `table_count` tables of 30 columns, each with a foreign key to the one before, as the
/// `performance` job's 1 MiB file has them.
fn chained_sql(table_count: usize) -> String {
    let columns: String = (3..=30)
        .map(|number| format!(", column_{number} varchar(120) NOT NULL DEFAULT 'unknown'"))
        .collect();
    let statements: Vec<String> = (0..table_count)
        .map(|number| {
            let previous = number.saturating_sub(1);
            format!("CREATE TABLE chained_{number} (id int PRIMARY KEY, previous_id int REFERENCES chained_{previous} (id){columns});")
        })
        .collect();
    statements.join("\n")
}

#[test]
fn a_chain_of_750_tables_is_laid_out_quickly() {
    let mut canvas = start_canvas(&json!([]), ViewOptions::default());
    let parsed = parse_sql(&mut canvas, &chained_sql(750));
    let started = Instant::now();
    canvas.apply_import(&parsed, &json!("keep_both"));
    let elapsed = started.elapsed();
    assert!(elapsed.as_secs() < 5, "{elapsed:?}");
}
