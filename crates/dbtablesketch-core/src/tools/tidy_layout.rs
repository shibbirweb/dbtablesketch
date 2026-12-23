//! The design preview's tidy layout (Reset all positions, CV-05.2), ported function by function
//! from `features/canvas-ui/auto-layout.ts` so both cores lay a diagram out alike. Referenced
//! tables go on the left and the tables that point at them to their right, in columns; within a
//! column the order follows the tables each one is linked to. A group stays together as one
//! block with its own columns inside, and each note goes under the column of the table it was
//! nearest to. Pure: positions in, positions out.
//!
//! Where the TypeScript iterates a `Map` or a `Set`, this port keeps the same insertion order
//! (lists of indexes), and sums and comparisons run in the same order, so the positions come out
//! the same to the last bit.

use std::collections::HashMap;

/// A group's header height (`groupHeaderHeight` in `canvas-ui/table-geometry.ts`).
pub const GROUP_HEADER_HEIGHT: f64 = 30.0;
/// A group's padding around its tables (`groupPadding`).
pub const GROUP_PADDING: f64 = 20.0;

const TABLE_GAP_X: f64 = 72.0;
/// The space between two tables of a column.
pub(crate) const TABLE_GAP_Y: f64 = 36.0;
const BLOCK_GAP_X: f64 = 96.0;
/// The space between two blocks of a column.
pub(crate) const BLOCK_GAP_Y: f64 = 48.0;
const NOTE_GAP: f64 = 24.0;

/// A table as the layout reads it: its place, its size, its group and whether it is locked.
#[derive(Debug, Clone, PartialEq)]
pub struct LayoutTable {
    /// The table's id.
    pub id: String,
    /// Where the table is now.
    pub x: f64,
    /// Where the table is now.
    pub y: f64,
    /// The table's width.
    pub width: f64,
    /// The group the table is in, if any.
    pub group_id: Option<String>,
    /// The table's drawn height.
    pub height: f64,
    /// Whether the table is locked in place (the layout still counts it; the caller leaves it).
    pub is_locked: bool,
}

/// A relationship as the layout reads it: the table that references and the one referenced.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LayoutRelationship {
    /// The referencing table's id.
    pub from_table_id: String,
    /// The referenced table's id.
    pub to_table_id: String,
}

/// A note as the layout reads it: its place and its size.
#[derive(Debug, Clone, PartialEq)]
pub struct LayoutNote {
    /// The note's id.
    pub id: String,
    /// Where the note is now.
    pub x: f64,
    /// Where the note is now.
    pub y: f64,
    /// The note's width.
    pub width: f64,
    /// The note's height.
    pub height: f64,
}

/// What the layout reads.
pub struct LayoutInput<'snap> {
    /// The tables, in schema order.
    pub tables: Vec<LayoutTable>,
    /// The relationships, in schema order.
    pub relationships: Vec<LayoutRelationship>,
    /// The ids of the diagram's groups.
    pub group_ids: Vec<String>,
    /// The notes, in schema order.
    pub notes: Vec<LayoutNote>,
    /// Rounds a coordinate to the grid.
    pub snap: &'snap dyn Fn(f64) -> f64,
}

/// A place on the canvas.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Point {
    /// Left.
    pub x: f64,
    /// Top.
    pub y: f64,
}

/// The new places of the tables and the notes, by id.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct LayoutResult {
    /// Every table's place.
    pub table_positions: HashMap<String, Point>,
    /// Every note's place.
    pub note_positions: HashMap<String, Point>,
}

#[derive(Debug, Clone, Copy, Default)]
struct Size {
    width: f64,
    height: f64,
}

/// A number as JavaScript's `Math.round` gives it: halves round up, toward positive infinity
/// (`f64::round` rounds them away from zero). Exact for every finite number, including the
/// largest one below a half; a result of zero is always `+0`, which JavaScript writes the same.
pub fn javascript_round(value: f64) -> f64 {
    let floor = value.floor();
    let rounded = if value - floor >= 0.5 {
        floor + 1.0
    } else {
        floor
    };
    if rounded == 0.0 { 0.0 } else { rounded }
}

/// Links by item index, each list in the order the links were added, with no repeats
/// (a `Map<string, Set<string>>` in the TypeScript).
pub(crate) type Links = HashMap<usize, Vec<usize>>;

pub(crate) fn add_link(links: &mut Links, from: usize, to: usize) {
    if from == to {
        return;
    }
    let linked = links.entry(from).or_default();
    if !linked.contains(&to) {
        linked.push(to);
    }
}

/// Column numbers by relationships: an item that references nothing is in column 0, any other
/// one column after the furthest item it references. Cycles and self-references are cut.
pub(crate) fn columns_by_reference(
    item_ids: &[usize],
    references: &Links,
) -> HashMap<usize, usize> {
    // An item is in column 0 until its own references are counted, which cuts the cycles.
    let mut columns: HashMap<usize, usize> = HashMap::new();
    // The items being counted, each referenced by the one before it: its id, its next reference
    // and its column so far. A list, since a chain of tables can be longer than the call stack.
    let mut open_items: Vec<(usize, usize, usize)> = Vec::new();
    for &first_id in item_ids {
        if columns.contains_key(&first_id) {
            continue;
        }
        columns.insert(first_id, 0);
        open_items.push((first_id, 0, 0));
        while let Some((item_id, next_reference, column)) = open_items.last_mut() {
            let referenced_ids = references.get(item_id);
            let Some(&referenced_id) = referenced_ids.and_then(|ids| ids.get(*next_reference))
            else {
                columns.insert(*item_id, *column);
                open_items.pop();
                continue;
            };
            if referenced_id == *item_id {
                *next_reference += 1;
            } else if let Some(&referenced_column) = columns.get(&referenced_id) {
                *column = (*column).max(referenced_column + 1);
                *next_reference += 1;
            } else {
                columns.insert(referenced_id, 0);
                open_items.push((referenced_id, 0, 0));
            }
        }
    }
    columns
}

/// Orders the items of each column by the average row of the items they are linked to in the
/// column before (a sweep left to right, then one back), so linked items sit level.
fn ordered_columns(
    item_ids: &[usize],
    columns: &HashMap<usize, usize>,
    links: &Links,
    start_order: &dyn Fn(usize) -> f64,
) -> Vec<Vec<usize>> {
    let column_of = |item_id: usize| columns.get(&item_id).copied().unwrap_or(0);
    let column_count = item_ids
        .iter()
        .map(|&item_id| column_of(item_id))
        .max()
        .unwrap_or(0)
        + 1;
    let mut ordered: Vec<Vec<usize>> = vec![Vec::new(); column_count];
    let mut by_start_order = item_ids.to_vec();
    // A stable sort, as `Array.prototype.sort` is.
    by_start_order
        .sort_by(|first, second| javascript_comparison(start_order(*first) - start_order(*second)));
    for item_id in by_start_order {
        ordered[column_of(item_id)].push(item_id);
    }
    let set_rows = |rows: &mut HashMap<usize, f64>, column: &[usize]| {
        let last_row = column.len().saturating_sub(1).max(1) as f64;
        for (row, &item_id) in column.iter().enumerate() {
            rows.insert(item_id, row as f64 / last_row);
        }
    };
    let mut rows: HashMap<usize, f64> = HashMap::with_capacity(item_ids.len());
    for column in &ordered {
        set_rows(&mut rows, column);
    }
    // Sorting a column changes its own rows only, so a sweep over many columns stays linear.
    let mut sweep =
        |ordered: &mut Vec<Vec<usize>>, column_indexes: &[usize], neighbour_offset: i64| {
            for &column_index in column_indexes {
                let neighbour_column = column_index as i64 + neighbour_offset;
                let row_of = |item_id: usize| rows.get(&item_id).copied().unwrap_or(0.0);
                let weight = |item_id: usize| {
                    let mut sum = 0.0;
                    let mut count = 0usize;
                    for &linked_id in links.get(&item_id).into_iter().flatten() {
                        if column_of(linked_id) as i64 == neighbour_column {
                            sum += row_of(linked_id);
                            count += 1;
                        }
                    }
                    if count == 0 {
                        row_of(item_id)
                    } else {
                        sum / count as f64
                    }
                };
                let column = &mut ordered[column_index];
                let weights: HashMap<usize, f64> = column
                    .iter()
                    .map(|&item_id| (item_id, weight(item_id)))
                    .collect();
                let weight_of = |item_id: &usize| weights.get(item_id).copied().unwrap_or(0.0);
                column.sort_by(|first, second| {
                    javascript_comparison(weight_of(first) - weight_of(second))
                });
                set_rows(&mut rows, column);
            }
        };
    let indexes: Vec<usize> = (0..column_count).collect();
    sweep(&mut ordered, &indexes[1..], -1);
    let backwards: Vec<usize> = indexes[..column_count - 1].iter().rev().copied().collect();
    sweep(&mut ordered, &backwards, 1);
    ordered
}

/// A comparator's number as `Array.prototype.sort` reads it (`NaN` counts as equal).
fn javascript_comparison(difference: f64) -> std::cmp::Ordering {
    if difference < 0.0 {
        std::cmp::Ordering::Less
    } else if difference > 0.0 {
        std::cmp::Ordering::Greater
    } else {
        std::cmp::Ordering::Equal
    }
}

/// `Math.max(0, ...values)` for numbers that are not `NaN`.
fn largest_from_zero(values: impl IntoIterator<Item = f64>) -> f64 {
    values.into_iter().fold(0.0, f64::max)
}

/// Places sized items in columns, each column's items stacked and centered on the tallest.
fn place_columns(ordered: &[Vec<usize>], sizes: &[Size], gap_x: f64, gap_y: f64) -> Vec<Point> {
    let column_heights: Vec<f64> = ordered
        .iter()
        .map(|column| {
            column
                .iter()
                .enumerate()
                .fold(0.0, |total, (index, &item_id)| {
                    total + sizes[item_id].height + if index > 0 { gap_y } else { 0.0 }
                })
        })
        .collect();
    let tallest = largest_from_zero(column_heights.iter().copied());
    let mut positions = vec![Point::default(); sizes.len()];
    let mut x = 0.0;
    for (column, column_height) in ordered.iter().zip(&column_heights) {
        let column_width = largest_from_zero(column.iter().map(|&item_id| sizes[item_id].width));
        let mut y = (tallest - column_height) / 2.0;
        for &item_id in column {
            positions[item_id] = Point { x, y };
            y += sizes[item_id].height + gap_y;
        }
        if !column.is_empty() {
            x += column_width + gap_x;
        }
    }
    positions
}

/// The tidy layout of the input: a place for every table and every note (none without tables).
pub fn tidy_layout(input: &LayoutInput<'_>) -> LayoutResult {
    let LayoutInput {
        tables,
        relationships,
        group_ids,
        notes,
        snap,
    } = input;
    if tables.is_empty() {
        return LayoutResult::default();
    }
    // `new Map(tables.map(...))`: a repeated id keeps its last table.
    let tables_by_id: HashMap<&str, usize> = tables
        .iter()
        .enumerate()
        .map(|(index, table)| (table.id.as_str(), index))
        .collect();
    let start_order = |table_index: usize| tables[table_index].y * 10_000.0 + tables[table_index].x;

    // A block is a group, or a table in no group; blocks keep the order they are first met in.
    let mut block_keys: HashMap<(bool, &str), usize> = HashMap::new();
    let mut block_members: Vec<Vec<usize>> = Vec::new();
    let mut block_is_group: Vec<bool> = Vec::new();
    let mut block_of_table: Vec<usize> = Vec::with_capacity(tables.len());
    for table in tables {
        let group_id = table
            .group_id
            .as_deref()
            .filter(|group_id| !group_id.is_empty() && group_ids.iter().any(|id| id == group_id));
        let key = match group_id {
            Some(group_id) => (true, group_id),
            None => (false, table.id.as_str()),
        };
        let block = *block_keys.entry(key).or_insert_with(|| {
            block_members.push(Vec::new());
            block_is_group.push(key.0);
            block_members.len() - 1
        });
        block_of_table.push(block);
    }
    for (table_index, &block) in block_of_table.iter().enumerate() {
        block_members[block].push(table_index);
    }
    // The relationships whose two tables exist, by table index.
    let linked_tables: Vec<(usize, usize)> = relationships
        .iter()
        .filter_map(|relationship| {
            let from = tables_by_id.get(relationship.from_table_id.as_str())?;
            let to = tables_by_id.get(relationship.to_table_id.as_str())?;
            Some((*from, *to))
        })
        .collect();

    // Inside each block: columns of its tables by their relationships to each other.
    let table_sizes: Vec<Size> = tables
        .iter()
        .map(|table| Size {
            width: table.width,
            height: table.height,
        })
        .collect();
    let mut inside_positions = vec![Point::default(); tables.len()];
    let mut block_sizes = vec![Size::default(); block_members.len()];
    let mut links_inside: Vec<Vec<(usize, usize)>> = vec![Vec::new(); block_members.len()];
    for &(from, to) in &linked_tables {
        if block_of_table[from] == block_of_table[to] {
            links_inside[block_of_table[from]].push((from, to));
        }
    }
    for (block, members) in block_members.iter().enumerate() {
        let mut references = Links::new();
        let mut links = Links::new();
        for &(from, to) in &links_inside[block] {
            add_link(&mut references, from, to);
            add_link(&mut links, from, to);
            add_link(&mut links, to, from);
        }
        let ordered = ordered_columns(
            members,
            &columns_by_reference(members, &references),
            &links,
            &start_order,
        );
        let positions = place_columns(&ordered, &table_sizes, TABLE_GAP_X, TABLE_GAP_Y);
        let is_group = block_is_group[block];
        let offset_x = if is_group { GROUP_PADDING } else { 0.0 };
        let offset_y = if is_group {
            GROUP_PADDING + GROUP_HEADER_HEIGHT
        } else {
            0.0
        };
        let mut right: f64 = 0.0;
        let mut bottom: f64 = 0.0;
        for &table_index in members {
            let position = positions[table_index];
            inside_positions[table_index] = Point {
                x: position.x + offset_x,
                y: position.y + offset_y,
            };
            right = right.max(position.x + tables[table_index].width);
            bottom = bottom.max(position.y + tables[table_index].height);
        }
        block_sizes[block] = Size {
            width: right + offset_x * 2.0,
            height: bottom + offset_y + if is_group { GROUP_PADDING } else { 0.0 },
        };
    }

    // The blocks: columns by the relationships between their tables.
    let block_ids: Vec<usize> = (0..block_members.len()).collect();
    let mut block_references = Links::new();
    let mut block_links = Links::new();
    for &(from, to) in &linked_tables {
        let (from_block, to_block) = (block_of_table[from], block_of_table[to]);
        add_link(&mut block_references, from_block, to_block);
        add_link(&mut block_links, from_block, to_block);
        add_link(&mut block_links, to_block, from_block);
    }
    let block_start_order = |block: usize| {
        block_members[block]
            .iter()
            .map(|&table_index| start_order(table_index))
            .fold(f64::INFINITY, f64::min)
    };
    let ordered_blocks = ordered_columns(
        &block_ids,
        &columns_by_reference(&block_ids, &block_references),
        &block_links,
        &block_start_order,
    );
    let block_positions = place_columns(&ordered_blocks, &block_sizes, BLOCK_GAP_X, BLOCK_GAP_Y);

    // The layout starts where the diagram's top-left table was, on the grid.
    let origin_x = tables
        .iter()
        .map(|table| table.x)
        .fold(f64::INFINITY, f64::min);
    let origin_y = tables
        .iter()
        .map(|table| table.y)
        .fold(f64::INFINITY, f64::min);
    let mut table_positions: HashMap<String, Point> = HashMap::new();
    for (table_index, table) in tables.iter().enumerate() {
        let block = block_positions[block_of_table[table_index]];
        let inside = inside_positions[table_index];
        let place = Point {
            x: snap(origin_x + block.x + inside.x),
            y: snap(origin_y + block.y + inside.y),
        };
        table_positions.insert(table.id.clone(), place);
    }

    // Notes: under the column of blocks holding the table each note was nearest to, at that
    // table's x, one below the other.
    let nearest_table = |note: &LayoutNote| {
        let note_center_x = note.x + note.width / 2.0;
        let note_center_y = note.y + note.height / 2.0;
        let distance = |table: &LayoutTable| {
            (table.x + table.width / 2.0 - note_center_x)
                .hypot(table.y + table.height / 2.0 - note_center_y)
        };
        let mut nearest = 0;
        for (table_index, table) in tables.iter().enumerate().skip(1) {
            if distance(table) < distance(&tables[nearest]) {
                nearest = table_index;
            }
        }
        nearest
    };
    let mut column_bottoms: Vec<f64> = ordered_blocks
        .iter()
        .map(|column| {
            largest_from_zero(
                column
                    .iter()
                    .map(|&block| block_positions[block].y + block_sizes[block].height),
            )
        })
        .collect();
    let mut note_positions: HashMap<String, Point> = HashMap::new();
    for note in notes {
        let table_index = nearest_table(note);
        // `tablePositions.get(table.id)`: the place of the last table with that id.
        let table_x = table_positions
            .get(&tables[table_index].id)
            .map_or(origin_x, |place| place.x);
        let block = block_of_table[table_index];
        let column_index = ordered_blocks
            .iter()
            .position(|column| column.contains(&block))
            .unwrap_or(0);
        let note_y = column_bottoms[column_index] + BLOCK_GAP_Y;
        column_bottoms[column_index] = note_y + note.height + NOTE_GAP - BLOCK_GAP_Y;
        note_positions.insert(
            note.id.clone(),
            Point {
                x: snap(table_x),
                y: snap(origin_y + note_y),
            },
        );
    }
    LayoutResult {
        table_positions,
        note_positions,
    }
}
