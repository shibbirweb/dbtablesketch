// What one DELETE or UPDATE does to other tables by cascading foreign keys (DB-15.8). SQL Server
// wants the tables it reaches to form a tree: none comes twice, whichever table the statement starts
// from (https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/mssqlserver-1785-database-engine-error).
// Rows that are deleted and rows that are updated go on by different keys: `SET NULL` updates the
// rows it reaches, so only the `ON UPDATE` keys to their table follow it. SQL Server 2022 answers the
// same for every case of `../export/sqlserver-on-database.test.ts`.

import type { Dialect, ReferentialAction, Relationship } from "@dbtablesketch/core-protocol";

/** What happens to the rows of a table. */
export type RowChange = "deleted" | "updated";

/** Rows of the referenced table are changed one way, so those of the referencing table another. */
export type CascadeStep = { cause: RowChange; effect: RowChange };

/** Why a foreign key cannot join the tree: tables by position, and whether it closes a circle. */
export type CascadeConflict = { start: number; reached: number; isCircle: boolean };

/** The actions of a foreign key. */
export type KeyActions = Pick<Relationship, "on_delete" | "on_update">;

/** Dialects that refuse a second cascading path to a table (SQL Server's error 1785, DB-15.8). */
const dialectsRefusingCascadePaths: readonly Dialect[] = ["sqlserver"];

export const refusesCascadePaths = (dialect: Dialect): boolean =>
  dialectsRefusingCascadePaths.includes(dialect);

/** Whether the action goes on to the referencing table: only these three do (Microsoft's 1785). */
const startsCascade = (action: ReferentialAction | null) =>
  action === "cascade" || action === "set_null" || action === "set_default";

/** What the key's actions do; a delete that sets null or the default updates the rows it reaches. */
function cascadeSteps({ on_delete, on_update }: KeyActions): CascadeStep[] {
  const steps: CascadeStep[] = [];
  if (startsCascade(on_delete)) {
    steps.push({ cause: "deleted", effect: on_delete === "cascade" ? "deleted" : "updated" });
  }
  if (startsCascade(on_update)) {
    steps.push({ cause: "updated", effect: "updated" });
  }
  return steps;
}

/** Each table is two places, one for each change of its rows. */
const placeOf = (table: number, change: RowChange) => table * 2 + (change === "updated" ? 1 : 0);
const tableOf = (place: number) => Math.floor(place / 2);

export class CascadeTree {
  /** The places each place goes on to, and the places it is reached from. */
  private readonly effects: number[][];
  private readonly causes: number[][];
  /** Tables joined by any foreign keys share a root; a key between two groups closes nothing. */
  private readonly parents: number[];

  constructor(tableCount: number) {
    this.effects = Array.from({ length: tableCount * 2 }, () => []);
    this.causes = Array.from({ length: tableCount * 2 }, () => []);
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

  /** The places reached from one, itself first, the nearest before the others. */
  private reachedFrom(start: number, neighbors: number[][]): Set<number> {
    const reached = new Set([start]);
    for (const place of reached) {
      for (const neighbor of neighbors[place]!) {
        reached.add(neighbor);
      }
    }
    return reached;
  }

  /** Adds what a key's actions do, unless it would close something, which is given. */
  join(referenced: number, referencing: number, actions: KeyActions): CascadeConflict | undefined {
    const steps = cascadeSteps(actions);
    const conflict = steps
      .map((step) => this.conflictOf(referenced, referencing, step))
      .find((found) => found !== undefined);
    if (!conflict) {
      steps.forEach((step) => this.add(referenced, referencing, step));
    }
    return conflict;
  }

  /** What a step from `referenced` to `referencing` would close, if anything. */
  conflictOf(
    referenced: number,
    referencing: number,
    { cause, effect }: CascadeStep,
  ): CascadeConflict | undefined {
    if (this.rootOf(referenced) !== this.rootOf(referencing)) {
      return undefined;
    }
    const tablesBelow = new Set(
      [...this.reachedFrom(placeOf(referencing, effect), this.effects)].map(tableOf),
    );
    if (tablesBelow.has(referenced)) {
      return { start: referenced, reached: referencing, isCircle: true };
    }
    const above = this.reachedFrom(placeOf(referenced, cause), this.causes);
    // A table below that is already reached from a place above would be reached twice.
    const walked = new Set<number>();
    for (const reached of tablesBelow) {
      const waiting = [placeOf(reached, "deleted"), placeOf(reached, "updated")];
      for (const place of waiting) {
        if (above.has(place)) {
          const start = tableOf(place);
          // A circle back to the key's own table is named by both of the key's tables.
          return start === reached && reached === referencing
            ? { start: referenced, reached, isCircle: true }
            : { start, reached, isCircle: start === reached };
        }
        for (const neighbor of this.causes[place]!) {
          if (!walked.has(neighbor)) {
            walked.add(neighbor);
            waiting.push(neighbor);
          }
        }
      }
    }
    return undefined;
  }

  add(referenced: number, referencing: number, { cause, effect }: CascadeStep): void {
    const causePlace = placeOf(referenced, cause);
    const effectPlace = placeOf(referencing, effect);
    this.effects[causePlace]!.push(effectPlace);
    this.causes[effectPlace]!.push(causePlace);
    this.parents[this.rootOf(referencing)] = this.rootOf(referenced);
  }
}
