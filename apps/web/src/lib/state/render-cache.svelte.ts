// RenderCache (11-ui-architecture.md, State): render data for the objects in the subscribed view
// rectangle, plus stubs for the far ends of their relationships, at the current level of detail.
// Replaced by every `viewport.set` answer and patched from `changed` (`upserted`, `removed`).
import type {
  Detail,
  EventPayload,
  Id,
  IndexEntry,
  Rect,
  RenderData,
} from "@dbtablesketch/core-protocol";

function meets(box: { x: number; y: number; w: number; h: number }, rect: Rect): boolean {
  return (
    box.x <= rect.x + rect.w &&
    box.x + box.w >= rect.x &&
    box.y <= rect.y + rect.h &&
    box.y + box.h >= rect.y
  );
}

/** Each cached object's JSON, made once: a pan compares the same cached objects many times. */
const cachedJson = new WeakMap<RenderData, string>();

function jsonOf(data: RenderData): string {
  let json = cachedJson.get(data);
  if (json === undefined) {
    json = JSON.stringify(data);
    cachedJson.set(data, json);
  }
  return json;
}

/** Whether two render data objects say the same; they are small, flat JSON from the core. */
function isSameRenderData(first: RenderData, second: RenderData): boolean {
  return first.kind === second.kind && jsonOf(first) === JSON.stringify(second);
}

export class RenderCache {
  objects = $state.raw<ReadonlyMap<Id, RenderData>>(new Map());
  detail = $state<Detail>("full");
  /** The rectangle the core sends updates for, or null before the first `viewport.set`. */
  rect: Rect | null = null;
  /** Counts requests to ask the core for the rectangle again; the canvas watches it. */
  refreshRequests = $state(0);

  /**
   * Takes a `viewport.set` answer. Every answer holds new objects, so an object equal to the one
   * already cached is kept: the canvas reuses nodes and lines by identity, and a pan then
   * rebuilds only what came into view (PF-01.4).
   */
  replace(render: RenderData[], rect: Rect, detail: Detail): void {
    this.rect = rect;
    this.detail = detail;
    const previous = this.objects;
    this.objects = new Map(
      render.map((data) => {
        const cached = previous.get(data.id);
        return [data.id, cached && isSameRenderData(cached, data) ? cached : data];
      }),
    );
  }

  /** Asks the canvas to send the rectangle again (sizes changed, CO-12.3). */
  requestRefresh(): void {
    this.refreshRequests += 1;
  }

  clear(): void {
    this.rect = null;
    this.objects = new Map();
  }

  /**
   * Patches the cache from a `changed` event. When an object left the rectangle or came into it,
   * it asks for the rectangle again (its relationships and stubs change with it).
   */
  applyChange(change: EventPayload<"changed">): void {
    const objects = new Map(this.objects);
    let hasChanged = false;
    for (const data of change.upserted) {
      const existing = objects.get(data.id);
      // A stub never replaces the table's full render data.
      if (data.kind === "table" && data.stub && existing?.kind === "table" && !existing.stub) {
        continue;
      }
      objects.set(data.id, data);
      hasChanged = true;
    }
    for (const id of change.removed) {
      hasChanged = objects.delete(id) || hasChanged;
    }
    const needsRefresh =
      this.rect !== null &&
      (this.#crossesRect(change.index, objects) || this.#hasOutdated(change, objects));
    if (hasChanged) {
      this.objects = objects;
    }
    if (needsRefresh) {
      this.refreshRequests += 1;
    }
  }

  /**
   * Whether a changed object is still cached as it was: the change did not send it, so it is off
   * screen now (a line whose far tables both moved away with a restored version).
   */
  #hasOutdated(change: EventPayload<"changed">, objects: Map<Id, RenderData>): boolean {
    const sentIds = new Set(change.upserted.map((data) => data.id));
    return change.ids.some((id) => objects.has(id) && !sentIds.has(id));
  }

  /** Whether a moved or resized object left the rectangle, or a cached stub came into it. */
  #crossesRect(entries: IndexEntry[], objects: Map<Id, RenderData>): boolean {
    const rect = this.rect!;
    return entries.some((entry) => {
      const cached = objects.get(entry.id);
      const isInside = meets(entry, rect);
      if (!cached) {
        return isInside;
      }
      const isStub = cached.kind === "table" && cached.stub === true;
      return isStub ? isInside : !isInside;
    });
  }
}
