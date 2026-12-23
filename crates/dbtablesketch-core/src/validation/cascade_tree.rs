//! The tables one DELETE or UPDATE reaches by cascading foreign keys (DB-15.8; `cascade-tree.ts` in
//! the TypeScript core). SQL Server wants them to form a tree: no table comes twice, whichever
//! table the statement starts from
//! (<https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/mssqlserver-1785-database-engine-error>).

/// Why a foreign key cannot join the tree: tables by position, and whether it closes a circle.
pub struct CascadeConflict {
    pub start: usize,
    pub reached: usize,
    pub is_circle: bool,
}

pub struct CascadeTree {
    /// The tables each table's rows cascade to.
    referencing: Vec<Vec<usize>>,
    /// The tables each table is reached from.
    referenced: Vec<Vec<usize>>,
    /// Tables joined by any foreign keys share a root; a key between two groups closes nothing.
    parents: Vec<usize>,
}

/// The tables reached from one, itself first, the nearest before the others, and a mark on each.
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
            referencing: vec![Vec::new(); table_count],
            referenced: vec![Vec::new(); table_count],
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

    /// What a foreign key from `referencing` to `referenced` would close, if anything.
    pub fn conflict_of(
        &mut self,
        referenced: usize,
        referencing: usize,
    ) -> Option<CascadeConflict> {
        if self.root_of(referenced) != self.root_of(referencing) {
            return None;
        }
        let (below, is_below) = reached_from(referencing, &self.referencing);
        if is_below[referenced] {
            return Some(CascadeConflict {
                start: referenced,
                reached: referencing,
                is_circle: true,
            });
        }
        let (_, is_above) = reached_from(referenced, &self.referenced);
        // A table below that is already reached from one above would be reached twice.
        let mut is_walked = vec![false; self.parents.len()];
        for reached in below {
            let mut waiting = vec![reached];
            let mut next = 0;
            while next < waiting.len() {
                let position = waiting[next];
                if is_above[position] {
                    return Some(CascadeConflict {
                        start: position,
                        reached,
                        is_circle: false,
                    });
                }
                for &neighbor in &self.referenced[position] {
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

    pub fn add(&mut self, referenced: usize, referencing: usize) {
        self.referencing[referenced].push(referencing);
        self.referenced[referencing].push(referenced);
        let referencing_root = self.root_of(referencing);
        self.parents[referencing_root] = self.root_of(referenced);
    }
}
