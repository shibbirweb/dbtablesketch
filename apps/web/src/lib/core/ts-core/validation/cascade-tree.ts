// The tables one DELETE or UPDATE reaches by cascading foreign keys (DB-15.8). SQL Server wants
// them to form a tree: no table comes twice, whichever table the statement starts from
// (https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/mssqlserver-1785-database-engine-error).

/** Why a foreign key cannot join the tree: tables by position, and whether it closes a circle. */
export type CascadeConflict = { start: number; reached: number; isCircle: boolean };

export class CascadeTree {
  /** The tables each table's rows cascade to, and the tables they are reached from. */
  private readonly referencing: number[][];
  private readonly referenced: number[][];
  /** Tables joined by any foreign keys share a root; a key between two groups closes nothing. */
  private readonly parents: number[];

  constructor(tableCount: number) {
    this.referencing = Array.from({ length: tableCount }, () => []);
    this.referenced = Array.from({ length: tableCount }, () => []);
    this.parents = Array.from({ length: tableCount }, (_, position) => position);
  }

  private rootOf(position: number): number {
    let root = position;
    while (this.parents[root] !== root) {
      this.parents[root] = this.parents[this.parents[root]!]!;
      root = this.parents[root]!;
    }
    return root;
  }

  /** The tables reached from one, itself first, the nearest before the others. */
  private reachedFrom(start: number, neighbors: number[][]): Set<number> {
    const reached = new Set([start]);
    for (const position of reached) {
      for (const neighbor of neighbors[position]!) {
        reached.add(neighbor);
      }
    }
    return reached;
  }

  /** What a foreign key from `referencing` to `referenced` would close, if anything. */
  conflictOf(referenced: number, referencing: number): CascadeConflict | undefined {
    if (this.rootOf(referenced) !== this.rootOf(referencing)) {
      return undefined;
    }
    const below = this.reachedFrom(referencing, this.referencing);
    if (below.has(referenced)) {
      return { start: referenced, reached: referencing, isCircle: true };
    }
    const above = this.reachedFrom(referenced, this.referenced);
    // A table below that is already reached from one above would be reached twice.
    const walked = new Set<number>();
    for (const reached of below) {
      const waiting = [reached];
      for (const position of waiting) {
        if (above.has(position)) {
          return { start: position, reached, isCircle: false };
        }
        for (const neighbor of this.referenced[position]!) {
          if (!walked.has(neighbor)) {
            walked.add(neighbor);
            waiting.push(neighbor);
          }
        }
      }
    }
    return undefined;
  }

  add(referenced: number, referencing: number): void {
    this.referencing[referenced]!.push(referencing);
    this.referenced[referencing]!.push(referenced);
    this.parents[this.rootOf(referencing)] = this.rootOf(referenced);
  }
}
