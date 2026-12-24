// DiagramIndex (11-ui-architecture.md, State): the light index of every table, group and note
// (`index.get`), then patched from `changed.index` and `changed.removed`. It carries names and
// boxes, so the tables panel, fit to view, unique names and keyboard order see every object, not
// only the ones on screen. One `$state.raw` map, replaced on every change.
import type { EventPayload, Id, IndexEntry, Rect } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { groupHeaderHeight, groupPadding } from "#lib/features/canvas-ui/table-geometry.ts";

import type { CoreSession } from "./core-session.svelte.ts";

const contextKey = Symbol("diagram-index");

export class DiagramIndex {
  entries = $state.raw<ReadonlyMap<Id, IndexEntry>>(new Map());
  /** Every table, in document order. */
  readonly tables = $derived([...this.entries.values()].filter((entry) => entry.kind === "table"));
  /** Every group, in the diagram's order of groups (the Tables list's, GR-10). */
  readonly groups = $derived([...this.entries.values()].filter((entry) => entry.kind === "group"));
  /** Each group's tables, worked out once per change of the index. */
  readonly #tablesByGroup = $derived.by(() => {
    // A plain map, rebuilt whole with the index.
    const tablesByGroup = new Map<Id, IndexEntry[]>();
    for (const table of this.tables) {
      if (table.group_id) {
        const groupTables = tablesByGroup.get(table.group_id);
        if (groupTables) {
          groupTables.push(table);
        } else {
          tablesByGroup.set(table.group_id, [table]);
        }
      }
    }
    return tablesByGroup;
  });

  async load(session: CoreSession): Promise<void> {
    const entries = await session.objectIndex();
    this.entries = new Map(entries.map((entry) => [entry.id, entry]));
  }

  applyChange(change: EventPayload<"changed">): void {
    if (change.index.length === 0 && change.removed.length === 0) {
      return;
    }
    const changedIds = new Set(change.index.map((entry) => entry.id));
    const removedIds = new Set(change.removed);
    if ([...this.entries.keys()].every((id) => changedIds.has(id) || removedIds.has(id))) {
      // Every object changed (a restored version, VH-04.2): the change is the whole index, in
      // the diagram's order, which objects that stayed may have a new place in.
      this.entries = new Map(change.index.map((entry) => [entry.id, entry]));
      return;
    }
    const entries = new Map(this.entries);
    for (const entry of change.index) {
      entries.set(entry.id, entry);
    }
    for (const id of change.removed) {
      entries.delete(id);
    }
    this.entries = withGroupOrder(entries, change.index);
  }

  get(id: Id): IndexEntry | undefined {
    return this.entries.get(id);
  }

  /** A group's tables (GR-02). */
  tablesOf(groupId: Id): readonly IndexEntry[] {
    return this.#tablesByGroup.get(groupId) ?? [];
  }

  tableCountOf(groupId: Id): number {
    return this.tablesOf(groupId).length;
  }

  /**
   * A group's region as the canvas draws it, as the design preview does (GR-01): its tables'
   * box with the padding and the header strip; the stored box for a group with no tables.
   */
  groupRegionOf(groupId: Id): Rect | null {
    const group = this.entries.get(groupId);
    const groupTables = this.tablesOf(groupId);
    if (groupTables.length === 0) {
      return group ? { x: group.x, y: group.y, w: group.w, h: group.h } : null;
    }
    const left = Math.min(...groupTables.map((table) => table.x));
    const top = Math.min(...groupTables.map((table) => table.y));
    const right = Math.max(...groupTables.map((table) => table.x + table.w));
    const bottom = Math.max(...groupTables.map((table) => table.y + table.h));
    return {
      x: left - groupPadding,
      y: top - groupPadding - groupHeaderHeight,
      w: right - left + groupPadding * 2,
      h: bottom - top + groupPadding * 2 + groupHeaderHeight,
    };
  }

  /** The box around every object, or null for an empty diagram. */
  bounds(): Rect | null {
    return this.boundsOf(this.entries.keys());
  }

  /** The box around some objects (zoom to selection, SE-08.2), or null when none is known. */
  boundsOf(ids: Iterable<Id>): Rect | null {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const id of ids) {
      const found = this.entries.get(id);
      const region = found?.kind === "group" ? this.groupRegionOf(id) : null;
      const entry = region ?? found;
      if (!entry) {
        continue;
      }
      left = Math.min(left, entry.x);
      top = Math.min(top, entry.y);
      right = Math.max(right, entry.x + entry.w);
      bottom = Math.max(bottom, entry.y + entry.h);
    }
    return Number.isFinite(left) ? { x: left, y: top, w: right - left, h: bottom - top } : null;
  }

  /**
   * Whether another table already has this name, compared without case (TB-03.2): any other table,
   * or those in the same schema as the table being renamed (DB-09.4).
   */
  hasTableNamed(tableName: string, renamedTableId?: Id): boolean {
    const wanted = tableName.trim().toLowerCase();
    const renamed = renamedTableId === undefined ? undefined : this.get(renamedTableId);
    return this.tables.some(
      (entry) =>
        entry.id !== renamedTableId &&
        entry.name.toLowerCase() === wanted &&
        (!renamed || entry.schema_name === renamed.schema_name),
    );
  }

  /** The first free `table_N` name (TB-02.1, TB-12.1). */
  nextTableName(): string {
    for (let number = 1; ; number++) {
      const candidate = `table_${number}`;
      if (!this.hasTableNamed(candidate)) {
        return candidate;
      }
    }
  }
}

/**
 * The entries with the changed groups in the order the change lists them, which is the diagram's
 * order of groups (the core lists groups that way), so a reorder of groups reaches the Tables
 * list (GR-10.1). Groups the change does not name keep their places.
 */
function withGroupOrder(
  entries: Map<Id, IndexEntry>,
  changed: readonly IndexEntry[],
): Map<Id, IndexEntry> {
  const changedGroupIds = changed
    .filter((entry) => entry.kind === "group")
    .map((entry) => entry.id);
  if (changedGroupIds.length < 2) {
    return entries;
  }
  const changedSet = new Set(changedGroupIds);
  const groupIds = [...entries.values()]
    .filter((entry) => entry.kind === "group")
    .map((entry) => entry.id);
  const nextChanged = changedGroupIds[Symbol.iterator]();
  const orderedGroupIds = groupIds.map((groupId) =>
    changedSet.has(groupId) ? nextChanged.next().value! : groupId,
  );
  const isSameOrder = orderedGroupIds.every((groupId, position) => groupId === groupIds[position]);
  if (isSameOrder) {
    return entries;
  }
  // A plain map, handed over whole as the new index.
  const ordered = new Map<Id, IndexEntry>();
  const nextGroup = orderedGroupIds[Symbol.iterator]();
  for (const entry of entries.values()) {
    const placed = entry.kind === "group" ? entries.get(nextGroup.next().value!)! : entry;
    ordered.set(placed.id, placed);
  }
  return ordered;
}

export function provideDiagramIndex(index: DiagramIndex): DiagramIndex {
  return setContext(contextKey, index);
}

export function useDiagramIndex(): DiagramIndex {
  return getContext<DiagramIndex>(contextKey);
}
