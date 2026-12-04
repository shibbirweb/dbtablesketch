// Layout operations: positions, sizes, collapsing, locking and the shape of relationship lines.
// They change only the layout section, so they never mark the schema as changed
// (06-data-model.md, Principles).
import type {
  Diagram,
  Id,
  Relationship,
  RelationshipLayout,
  RelationshipRoute,
} from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { defaultTableWidth } from "../defaults";
import { collectObjectIds, requireRelationship } from "../document-lookup";
import { isBoolean, isFiniteNumber, isRecord } from "../field-checks";
import { defaultGroupSize, defaultNoteSize } from "../geometry";
import type { ChangeTracker, OperationHandlers } from "./operation-context";
import type { ChangeRecorder } from "../change-recorder";

type LayoutKind = "table" | "group" | "note";

function layoutKindOf(document: Diagram, id: Id): LayoutKind {
  const kind = collectObjectIds(document).get(id);
  if (kind === "table" || kind === "group" || kind === "note") {
    return kind;
  }
  if (kind) {
    throw new CoreFailure("invalid_op", `A ${kind} has no position or size of its own`, { id });
  }
  throw new CoreFailure("not_found", `Object ${id} does not exist`, { id });
}

/** The layout entry of an object, created with defaults (recorded) when the file had none. */
function layoutEntry(document: Diagram, recorder: ChangeRecorder, kind: LayoutKind, id: Id) {
  const layout = document.layout;
  if (kind === "table") {
    if (!layout.tables[id]) {
      recorder.setField(layout.tables, id, {
        x: 0,
        y: 0,
        width: defaultTableWidth,
        collapsed: false,
        locked: false,
      });
    }
    return layout.tables[id]!;
  }
  if (kind === "group") {
    if (!layout.groups[id]) {
      recorder.setField(layout.groups, id, { x: 0, y: 0, ...defaultGroupSize, collapsed: false });
    }
    return layout.groups[id]!;
  }
  if (!layout.notes[id]) {
    recorder.setField(layout.notes, id, { x: 0, y: 0, ...defaultNoteSize });
  }
  return layout.notes[id]!;
}

function requireSize(value: unknown, field: string): number {
  if (!isFiniteNumber(value) || (value as number) <= 0) {
    throw new CoreFailure("invalid_op", `${field} must be a number above 0`, { field });
  }
  return value as number;
}

/**
 * A route as the file stores it, whole numbers as the design preview keeps them, or a failure
 * when it is not one: two sides, left or right, and one horizontal run fewer than vertical runs.
 */
function checkedRoute(route: unknown, relationshipId: Id): RelationshipRoute {
  const isSide = (side: unknown) => side === "left" || side === "right";
  const isNumberList = (list: unknown): list is number[] =>
    Array.isArray(list) && list.every((value) => isFiniteNumber(value));
  if (
    !isRecord(route) ||
    !isSide(route.from_side) ||
    !isSide(route.to_side) ||
    !isNumberList(route.vertical_xs) ||
    !isNumberList(route.horizontal_ys) ||
    route.horizontal_ys.length !== Math.max(0, route.vertical_xs.length - 1)
  ) {
    throw new CoreFailure(
      "invalid_op",
      "layout.route: route must be null or from_side and to_side (left or right), vertical_xs and one fewer horizontal_ys",
      { id: relationshipId },
    );
  }
  return {
    from_side: route.from_side as RelationshipRoute["from_side"],
    to_side: route.to_side as RelationshipRoute["to_side"],
    vertical_xs: route.vertical_xs.map(Math.round),
    horizontal_ys: route.horizontal_ys.map(Math.round),
  };
}

/**
 * Puts a line back on its automatic route: removes its bend and its route, keeping a reversed
 * flow; an entry left with nothing is removed.
 */
function resetLine(document: Diagram, recorder: ChangeRecorder, relationshipId: Id) {
  const entry = document.layout.relationships[relationshipId];
  if (!entry) {
    return;
  }
  if (entry.flow_reversed) {
    recorder.deleteEntry(entry as Record<string, unknown>, "bend");
    recorder.deleteEntry(entry as Record<string, unknown>, "route");
  } else {
    recorder.deleteEntry(document.layout.relationships, relationshipId);
  }
}

/** Sets one shape of a line (a bend or a route) and removes the other: a line has one at most. */
function placeLineShape(
  document: Diagram,
  recorder: ChangeRecorder,
  relationshipId: Id,
  shape: { bend: NonNullable<RelationshipLayout["bend"]> } | { route: RelationshipRoute },
) {
  const entry = document.layout.relationships[relationshipId];
  if (!entry) {
    recorder.setField(document.layout.relationships, relationshipId, shape);
  } else if ("bend" in shape) {
    recorder.deleteEntry(entry as Record<string, unknown>, "route");
    recorder.setField(entry, "bend", shape.bend);
  } else {
    recorder.deleteEntry(entry as Record<string, unknown>, "bend");
    recorder.setField(entry, "route", shape.route);
  }
}

/** The line is drawn from its tables, so touching them brings it into `changed.upserted`. */
function touchLine(change: ChangeTracker, relationship: Relationship) {
  change.touch(relationship.id, relationship.from.table_id, relationship.to.table_id);
}

export const layoutOperations: OperationHandlers = {
  "layout.move": (operation, { document, recorder, change }) => {
    if (!Array.isArray(operation.moves)) {
      throw new CoreFailure("invalid_op", "layout.move: moves must be a list");
    }
    for (const move of operation.moves) {
      if (!isRecord(move) || !isFiniteNumber(move.x) || !isFiniteNumber(move.y)) {
        throw new CoreFailure(
          "invalid_op",
          "layout.move: every move needs an id and finite x and y",
        );
      }
      const entry = layoutEntry(document, recorder, layoutKindOf(document, move.id), move.id);
      recorder.setField(entry, "x", move.x);
      recorder.setField(entry, "y", move.y);
      change.touch(move.id);
    }
  },
  "layout.resize": (operation, { document, recorder, change }) => {
    const kind = layoutKindOf(document, operation.id);
    const entry = layoutEntry(document, recorder, kind, operation.id);
    recorder.setField(entry, "width", requireSize(operation.width, "width"));
    if (operation.height !== undefined) {
      if (kind === "table") {
        throw new CoreFailure("invalid_op", "A table's height comes from its columns", {
          id: operation.id,
        });
      }
      const sizedEntry = entry as { height: number };
      recorder.setField(sizedEntry, "height", requireSize(operation.height, "height"));
    }
    change.touch(operation.id);
  },
  "layout.collapse": (operation, { document, recorder, change }) => {
    if (!Array.isArray(operation.ids) || !isBoolean(operation.collapsed)) {
      throw new CoreFailure("invalid_op", "layout.collapse needs a list of ids and collapsed");
    }
    for (const id of operation.ids) {
      const kind = layoutKindOf(document, id);
      if (kind === "note") {
        throw new CoreFailure("invalid_op", "A note cannot be collapsed", { id });
      }
      const entry = layoutEntry(document, recorder, kind, id) as { collapsed: boolean };
      recorder.setField(entry, "collapsed", operation.collapsed);
      change.touch(id);
    }
  },
  "layout.lock": (operation, { document, recorder, change }) => {
    if (!Array.isArray(operation.ids) || !isBoolean(operation.locked)) {
      throw new CoreFailure("invalid_op", "layout.lock needs a list of ids and locked");
    }
    for (const id of operation.ids) {
      const kind = layoutKindOf(document, id);
      if (kind !== "table") {
        throw new CoreFailure("invalid_op", `Only tables can be locked, not a ${kind}`, { id });
      }
      const entry = layoutEntry(document, recorder, kind, id) as { locked: boolean };
      recorder.setField(entry, "locked", operation.locked);
      change.touch(id);
    }
  },
  "layout.bend": (operation, { document, recorder, change }) => {
    const { relationship } = requireRelationship(document, operation.id);
    const bend = operation.bend;
    if (bend === null) {
      resetLine(document, recorder, relationship.id);
    } else if (isRecord(bend) && isFiniteNumber(bend.dx) && isFiniteNumber(bend.dy)) {
      placeLineShape(document, recorder, relationship.id, { bend: { dx: bend.dx, dy: bend.dy } });
    } else {
      throw new CoreFailure("invalid_op", "layout.bend: bend must be null or finite dx and dy", {
        id: relationship.id,
      });
    }
    touchLine(change, relationship);
  },
  "layout.route": (operation, { document, recorder, change }) => {
    const { relationship } = requireRelationship(document, operation.id);
    if (operation.route === null) {
      resetLine(document, recorder, relationship.id);
    } else {
      const route = checkedRoute(operation.route, relationship.id);
      placeLineShape(document, recorder, relationship.id, { route });
    }
    touchLine(change, relationship);
  },
  "layout.flow": (operation, { document, recorder, change }) => {
    const { relationship } = requireRelationship(document, operation.id);
    if (typeof operation.reversed !== "boolean") {
      throw new CoreFailure("invalid_op", "layout.flow: reversed must be true or false", {
        id: relationship.id,
      });
    }
    const entry = document.layout.relationships[relationship.id];
    if (operation.reversed) {
      if (entry) {
        recorder.setField(entry, "flow_reversed", true);
      } else {
        recorder.setField(document.layout.relationships, relationship.id, { flow_reversed: true });
      }
    } else if (entry?.bend || entry?.route) {
      recorder.deleteEntry(entry as Record<string, unknown>, "flow_reversed");
    } else if (entry) {
      recorder.deleteEntry(document.layout.relationships, relationship.id);
    }
    touchLine(change, relationship);
  },
};
