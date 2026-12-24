// What compare mode makes of the core's `diff` answer (VH-05): the changes it counts and steps
// through (D8 and D9 of the compare versions plan), the mark of every drawn object, and where a
// change is on the canvas and what it is called. Pure, on the document of both sides.
import type {
  Column,
  Diagram,
  RelationshipEnd,
  RequestResult,
  Table,
} from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";
import { documentOfBothSides, type BothSides } from "@dbtablesketch/file-format/both-sides";
import { shownTableName } from "@dbtablesketch/file-format/schema-names";

import type { ChangeMark, ChangeMarks } from "#lib/features/canvas-ui/change-marks.ts";
import type { CanvasPlace } from "#lib/features/shell/read-only-canvas.svelte";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

type Difference = RequestResult<"diff">;
export type DifferentObject = Difference["added"][number];

/** One change the bar counts and steps to. */
export type CountedChange = { object: DifferentObject; mark: ChangeMark };

export type Comparison = {
  /** The two sides as they are, for the list (VH-08). */
  base: BothSides["document"];
  other: BothSides["document"];
  /** The document to draw: the newer side with what was removed put back. */
  document: BothSides["document"];
  marks: ChangeMarks;
  /** In the answer's order: added, changed, removed. */
  changes: CountedChange[];
  counts: Record<ChangeMark, number>;
  /** The id an object of the answer has in `document`. */
  drawnIdOf: BothSides["drawnIdOf"];
  placeOf: (change: CountedChange) => CanvasPlace;
  describe: (change: CountedChange) => string;
};

const changeMarks = ["added", "changed", "removed"] as const satisfies readonly ChangeMark[];
/** A note is called by the start of its text. */
const longestNoteName = 60;

function readSide(bytes: ArrayBuffer): BothSides["document"] {
  const read = readDiagramFile(bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

/** `base` is the older file and `other` the newer one, with the core's answer for them. */
export function compareSides(
  base: ArrayBuffer,
  other: ArrayBuffer,
  difference: Difference,
): Comparison {
  const baseDocument = readSide(base);
  const otherDocument = readSide(other);
  const { document, drawnIdOf } = documentOfBothSides(
    baseDocument,
    otherDocument,
    difference.removed,
  );
  const tablesById = new Map(document.schema.tables.map((table) => [table.id, table]));
  const marks = marksOf(difference, drawnIdOf);
  const checksCountedWithColumn = checksOfNewOrGoneColumns(document.schema.tables, marks.column);

  const tableOf = (object: DifferentObject): Table | undefined =>
    object.table_id === undefined
      ? undefined
      : tablesById.get(drawnIdOf({ kind: "table", id: object.table_id, name: null }));

  /** Whether an object is a change of its own, so that nothing is counted twice. */
  function isCounted(object: DifferentObject, mark: ChangeMark): boolean {
    if (mark === "changed") {
      // With no field of its own changed, what changed in it is counted itself.
      return !("changes" in object) || (object.changes as unknown[]).length > 0;
    }
    const table = tableOf(object);
    if (table && marks.table.get(table.id) === mark) {
      return false;
    }
    return !(object.kind === "check" && checksCountedWithColumn.has(drawnIdOf(object)));
  }

  const changes = changeMarks.flatMap((mark) =>
    difference[mark]
      .filter((object) => isCounted(object, mark))
      .map((object) => ({ object, mark })),
  );
  const countOf = (mark: ChangeMark) => changes.filter((change) => change.mark === mark).length;

  function placeOf({ object }: CountedChange): CanvasPlace {
    const id = drawnIdOf(object);
    switch (object.kind) {
      case "table":
      case "group":
      case "note":
        return { objectIds: [id] };
      case "relationship": {
        const line = document.schema.relationships.find((relationship) => relationship.id === id);
        return line
          ? { objectIds: [line.from.table_id, line.to.table_id], relationshipId: id }
          : { objectIds: [] };
      }
      case "enum": {
        // An enum is drawn only as the type of the columns that use it.
        for (const table of document.schema.tables) {
          const column = table.columns.find(({ type }) => "enum_id" in type && type.enum_id === id);
          if (column) {
            return { objectIds: [table.id], columnId: column.id };
          }
        }
        return { objectIds: [] };
      }
      default: {
        const table = tableOf(object);
        if (!table) {
          return { objectIds: [] };
        }
        const column = table.columns.find(
          (tableColumn) =>
            (object.kind === "column" && tableColumn.id === id) ||
            (object.kind === "check" && hasCheck(tableColumn, id)),
        );
        return { objectIds: [table.id], ...(column ? { columnId: column.id } : {}) };
      }
    }
  }

  function describe({ object, mark }: CountedChange): string {
    const words = editorMessages.versionHistory.compare;
    const describeObject = words.objects[object.kind];
    return words.change(
      describeObject(nameOf(object), shownNameIn(document, tableOf(object))),
      mark,
    );
  }

  function nameOf(object: DifferentObject): string {
    const words = editorMessages.versionHistory.compare;
    const id = drawnIdOf(object);
    if (object.kind === "note") {
      return noteName(document.schema.notes.find((note) => note.id === id)?.content ?? "");
    }
    const table = object.kind === "table" ? tablesById.get(id) : undefined;
    if (table) {
      return shownNameIn(document, table);
    }
    if (object.name) {
      return object.name;
    }
    const line =
      object.kind === "relationship"
        ? document.schema.relationships.find((relationship) => relationship.id === id)
        : undefined;
    return line
      ? words.ends(
          endName(line.from, tablesById.get(line.from.table_id), document),
          endName(line.to, tablesById.get(line.to.table_id), document),
        )
      : words.unnamed;
  }

  return {
    base: baseDocument,
    other: otherDocument,
    document,
    marks,
    changes,
    counts: { added: countOf("added"), changed: countOf("changed"), removed: countOf("removed") },
    drawnIdOf,
    placeOf,
    describe,
  };
}

/** What a note is called: the start of its text. */
export function noteName(content: string): string {
  const [firstLine = ""] = content.trim().split("\n");
  if (firstLine === "") {
    return editorMessages.versionHistory.compare.emptyNote;
  }
  const characters = [...firstLine];
  return characters.length > longestNoteName
    ? `${characters.slice(0, longestNoteName).join("").trimEnd()}...`
    : firstLine;
}

/** A table's name with its schema when that side shows one (DB-09.3); empty for no table. */
export function shownNameIn(document: Diagram, table: Table | undefined): string {
  return table ? shownTableName(document, table) : "";
}

/** `orders.user_id`, or `orders.(shop_id, user_id)` for a line of several columns. */
export function endName(end: RelationshipEnd, table: Table | undefined, document: Diagram): string {
  const columnNames = end.column_ids.map(
    (columnId) => table?.columns.find((column) => column.id === columnId)?.name ?? "",
  );
  return `${shownNameIn(document, table)}.${
    columnNames.length === 1 ? columnNames[0] : `(${columnNames.join(", ")})`
  }`;
}

/** The mark of every object the canvas draws; an index, a check and an enum have none. */
function marksOf(difference: Difference, drawnIdOf: BothSides["drawnIdOf"]): ChangeMarks {
  const marks = {
    table: new Map<string, ChangeMark>(),
    column: new Map<string, ChangeMark>(),
    relationship: new Map<string, ChangeMark>(),
    group: new Map<string, ChangeMark>(),
    note: new Map<string, ChangeMark>(),
  };
  for (const mark of changeMarks) {
    for (const object of difference[mark]) {
      if (object.kind !== "index" && object.kind !== "check" && object.kind !== "enum") {
        // Only a removed object can be drawn under another id than its own.
        marks[object.kind].set(mark === "removed" ? drawnIdOf(object) : object.id, mark);
      }
    }
  }
  return marks;
}

function hasCheck(column: Column, checkId: string): boolean {
  return column.checks.some((check) => check.id === checkId);
}

/** The checks that came or went with their column, which is the change. */
function checksOfNewOrGoneColumns(
  tables: readonly Table[],
  columnMarks: ReadonlyMap<string, ChangeMark>,
): Set<string> {
  return new Set(
    tables
      .flatMap((table) => table.columns)
      .filter((column) => (columnMarks.get(column.id) ?? "changed") !== "changed")
      .flatMap((column) => column.checks.map((check) => check.id)),
  );
}
