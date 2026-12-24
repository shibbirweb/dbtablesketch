//! What one DELETE or UPDATE does to other tables by cascading foreign keys (DB-15.8;
//! `cascade-tree.ts` in the TypeScript core). SQL Server wants the tables it reaches to form a tree:
//! none comes twice, whichever table the statement starts from
//! (<https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/mssqlserver-1785-database-engine-error>).
//! Rows that are deleted and rows that are updated go on by different keys: `SET NULL` updates the
//! rows it reaches, so only the `ON UPDATE` keys to their table follow it. SQL Server 2022 answers
//! the same for every case of `sqlserver-on-database.test.ts`.

use crate::model::{Dialect, ReferentialAction};

/// Dialects that refuse a second cascading path to a table (SQL Server's error 1785, DB-15.8).
const DIALECTS_REFUSING_CASCADE_PATHS: &[Dialect] = &[Dialect::Sqlserver];

pub fn refuses_cascade_paths(dialect: Dialect) -> bool {
    DIALECTS_REFUSING_CASCADE_PATHS.contains(&dialect)
}

/// What happens to the rows of a table.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum RowChange {
    Deleted,
    Updated,
}

/// Rows of the referenced table are changed one way, so those of the referencing table another.
#[derive(Clone, Copy)]
pub struct CascadeStep {
    pub cause: RowChange,
    pub effect: RowChange,
}

/// Why a foreign key cannot join the tree: tables by position, and whether it closes a circle.
pub struct CascadeConflict {
    pub start: usize,
    pub reached: usize,
    pub is_circle: bool,
}

pub struct CascadeTree {
    /// The places each place goes on to.
    effects: Vec<Vec<usize>>,
    /// The places each place is reached from.
    causes: Vec<Vec<usize>>,
    /// Tables joined by any foreign keys share a root; a key between two groups closes nothing.
    parents: Vec<usize>,
}

/// Whether the action goes on to the referencing table: only these three do (Microsoft's 1785).
fn starts_cascade(action: Option<ReferentialAction>) -> bool {
    matches!(
        action,
        Some(
            ReferentialAction::Cascade | ReferentialAction::SetNull | ReferentialAction::SetDefault
        )
    )
}

/// What the key's actions do; a delete that sets null or the default updates the rows it reaches.
fn cascade_steps(
    on_delete: Option<ReferentialAction>,
    on_update: Option<ReferentialAction>,
) -> Vec<CascadeStep> {
    let mut steps = Vec::new();
    if starts_cascade(on_delete) {
        let effect = if on_delete == Some(ReferentialAction::Cascade) {
            RowChange::Deleted
        } else {
            RowChange::Updated
        };
        steps.push(CascadeStep {
            cause: RowChange::Deleted,
            effect,
        });
    }
    if starts_cascade(on_update) {
        steps.push(CascadeStep {
            cause: RowChange::Updated,
            effect: RowChange::Updated,
        });
    }
    steps
}

/// Each table is two places, one for each change of its rows.
fn place_of(table: usize, change: RowChange) -> usize {
    table * 2 + usize::from(change == RowChange::Updated)
}

fn table_of(place: usize) -> usize {
    place / 2
}

/// The places reached from one, itself first, the nearest before the others, and a mark on each.
fn reached_from(start: usize, neighbors: &[Vec<usize>]) -> (Vec<usize>, Vec<bool>) {
    let mut is_reached = vec![false; neighbors.len()];
    is_reached[start] = true;
    let mut reached = vec![start];
    let mut next = 0;
    while next < reached.len() {
        for &neighbor in &neighbors[reached[next]] {
            if !is_reached[neighbor] {
                is_reached[neighbor] = true;
                reached.push(neighbor);
            }
        }
        next += 1;
    }
    (reached, is_reached)
}

impl CascadeTree {
    pub fn new(table_count: usize) -> Self {
        Self {
            effects: vec![Vec::new(); table_count * 2],
            causes: vec![Vec::new(); table_count * 2],
            parents: (0..table_count).collect(),
        }
    }

    fn root_of(&mut self, position: usize) -> usize {
        let mut root = position;
        while self.parents[root] != root {
            self.parents[root] = self.parents[self.parents[root]];
            root = self.parents[root];
        }
        root
    }

    /// Adds what a key's actions do, unless it would close something, which is given.
    pub fn join(
        &mut self,
        referenced: usize,
        referencing: usize,
        on_delete: Option<ReferentialAction>,
        on_update: Option<ReferentialAction>,
    ) -> Option<CascadeConflict> {
        let steps = cascade_steps(on_delete, on_update);
        let conflict = steps
            .iter()
            .find_map(|&step| self.conflict_of(referenced, referencing, step));
        if conflict.is_none() {
            for step in steps {
                self.add(referenced, referencing, step);
            }
        }
        conflict
    }

    /// What a step from `referenced` to `referencing` would close, if anything.
    pub fn conflict_of(
        &mut self,
        referenced: usize,
        referencing: usize,
        step: CascadeStep,
    ) -> Option<CascadeConflict> {
        if self.root_of(referenced) != self.root_of(referencing) {
            return None;
        }
        // A table that is below in both ways is walked from twice, which finds nothing new.
        let (places_below, _) = reached_from(place_of(referencing, step.effect), &self.effects);
        if places_below
            .iter()
            .any(|&place| table_of(place) == referenced)
        {
            return Some(CascadeConflict {
                start: referenced,
                reached: referencing,
                is_circle: true,
            });
        }
        let (_, is_above) = reached_from(place_of(referenced, step.cause), &self.causes);
        // A table below that is already reached from a place above would be reached twice.
        let mut is_walked = vec![false; self.causes.len()];
        for reached in places_below.into_iter().map(table_of) {
            let mut waiting = vec![
                place_of(reached, RowChange::Deleted),
                place_of(reached, RowChange::Updated),
            ];
            let mut next = 0;
            while next < waiting.len() {
                let place = waiting[next];
                if is_above[place] {
                    let start = table_of(place);
                    let is_circle = start == reached;
                    // A circle back to the key's own table is named by both of the key's tables.
                    let is_own_table = is_circle && reached == referencing;
                    return Some(CascadeConflict {
                        start: if is_own_table { referenced } else { start },
                        reached,
                        is_circle,
                    });
                }
                for &neighbor in &self.causes[place] {
                    if !is_walked[neighbor] {
                        is_walked[neighbor] = true;
                        waiting.push(neighbor);
                    }
                }
                next += 1;
            }
        }
        None
    }

    pub fn add(&mut self, referenced: usize, referencing: usize, step: CascadeStep) {
        let cause_place = place_of(referenced, step.cause);
        let effect_place = place_of(referencing, step.effect);
        self.effects[cause_place].push(effect_place);
        self.causes[effect_place].push(cause_place);
        let referencing_root = self.root_of(referencing);
        self.parents[referencing_root] = self.root_of(referenced);
    }
}
