// DiagramIndex (11-ui-architecture.md, State): the light index of every table, group and note
// (`index.get`), then patched from `changed.index` and `changed.removed`. It carries names and
// boxes, so the tables panel, fit to view, unique names and keyboard order see every object, not
// only the ones on screen. One `$state.raw` map, replaced on every change.
import type { EventPayload, Id, IndexEntry, Rect } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import type { CoreSession } from "./core-session.svelte.ts";

const contextKey = Symbol("diagram-index");

export class DiagramIndex {
  entries = $state.raw<ReadonlyMap<Id, IndexEntry>>(new Map());
  /** Every table, in document order. */
  readonly tables = $derived([...this.entries.values()].filter((entry) => entry.kind === "table"));

  async load(session: CoreSession): Promise<void> {
    const entries = await session.objectIndex();
    this.entries = new Map(entries.map((entry) => [entry.id, entry]));
  }

  applyChange(change: EventPayload<"changed">): void {
    if (change.index.length === 0 && change.removed.length === 0) {
      return;
    }
    const entries = new Map(this.entries);
    for (const entry of change.index) {
      entries.set(entry.id, entry);
    }
    for (const id of change.removed) {
      entries.delete(id);
    }
    this.entries = entries;
  }

  get(id: Id): IndexEntry | undefined {
    return this.entries.get(id);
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
      const entry = this.entries.get(id);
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

  /** Whether another table already has this name, compared without case (TB-03.2). */
  hasTableNamed(tableName: string, exceptTableId?: Id): boolean {
    const wanted = tableName.trim().toLowerCase();
    return this.tables.some(
      (entry) => entry.id !== exceptTableId && entry.name.toLowerCase() === wanted,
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

export function provideDiagramIndex(index: DiagramIndex): DiagramIndex {
  return setContext(contextKey, index);
}

export function useDiagramIndex(): DiagramIndex {
  return getContext<DiagramIndex>(contextKey);
}
