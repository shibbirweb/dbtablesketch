// `diff` (09-core-interface.md, Tools; VH-05.1): what was added, changed and removed between two
// diagram files, by object id. Both files are read as `open` reads them, a newer app's file too,
// and compared as JSON: one table of the kinds of objects and one list of the fields that are only
// looks, as in the Rust core (crates/dbtablesketch-core/src/tools/document_diff.rs).
import type { RequestResult } from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";
import { knownDiagramParts } from "@dbtablesketch/file-format/known-parts";

import { CoreFailure } from "./core-failure";
import { fileProblemFailure } from "./file-problem-failure";

type DiffResult = RequestResult<"diff">;
type FieldChange = DiffResult["changed"][number]["changes"][number];
type ObjectKind = DiffResult["added"][number]["kind"];

/** An object of the document: a table, a column, a note or another with an id. */
type DocumentObject = { id: string; name: string | null } & Record<string, unknown>;

/** What holds lists of objects: the schema section, a table or a column. */
type ObjectOwner = Record<string, unknown>;

/**
 * Each list that holds objects with an id, and the kind of its objects, in the file's key order.
 * The same lists are looked for in every object: a table has columns, indexes and checks, and a
 * column has checks.
 */
const objectLists: readonly (readonly [listName: string, kind: ObjectKind])[] = [
  ["enums", "enum"],
  ["tables", "table"],
  ["columns", "column"],
  ["indexes", "index"],
  ["checks", "check"],
  ["relationships", "relationship"],
  ["groups", "group"],
  ["notes", "note"],
];

/**
 * The fields of the schema section that only change how an object looks. Positions, sizes, routes,
 * collapsed and locked are in the layout section, which is not compared at all.
 */
const layoutFields: readonly string[] = ["color", "font_size"];

/** The answer to `diff` for the files `base` (older) and `other` (newer). */
export function diffFiles(base: unknown, other: unknown): DiffResult {
  if (!(base instanceof ArrayBuffer) || !(other instanceof ArrayBuffer)) {
    throw new CoreFailure("invalid_request", "diff needs base and other as ArrayBuffers");
  }
  const older = readSchemaSection(base);
  const newer = readSchemaSection(other);
  const { added, changed } = differencesBetween(older, newer);
  // What the older file lost is what it would add to the newer one, in the older file's order.
  return { added, changed, removed: differencesBetween(newer, older).added };
}

function readSchemaSection(bytes: ArrayBuffer): ObjectOwner {
  const read = readDiagramFile(bytes);
  if (!read.ok) {
    throw fileProblemFailure(read.problem);
  }
  // A newer app's file keeps the fields this version does not know, which are not compared.
  return (read.readOnly ? knownDiagramParts(read.diagram) : read.diagram).schema;
}

function differencesBetween(before: ObjectOwner, after: ObjectOwner) {
  const differences: Pick<DiffResult, "added" | "changed"> = { added: [], changed: [] };
  compareObjectLists(before, after, undefined, differences);
  return differences;
}

/**
 * Compares the object lists of two owners and says whether they differ in more than the order of
 * their objects. `before` is empty for an object that was added, so everything in it was added.
 */
function compareObjectLists(
  before: ObjectOwner,
  after: ObjectOwner,
  tableId: string | undefined,
  differences: Pick<DiffResult, "added" | "changed">,
): boolean {
  let isDifferent = false;
  for (const [listName, kind] of objectLists) {
    const objectsBefore = objectsOf(before[listName]);
    const objectsBeforeById = new Map(objectsBefore.map((object) => [object.id, object]));
    let keptCount = 0;
    for (const object of objectsOf(after[listName])) {
      const entry = {
        kind,
        id: object.id,
        name: object.name,
        ...(tableId === undefined ? {} : { table_id: tableId }),
      };
      const innerTableId = kind === "table" ? object.id : tableId;
      const objectBefore = objectsBeforeById.get(object.id);
      if (objectBefore === undefined) {
        isDifferent = true;
        differences.added.push(entry);
        compareObjectLists({}, object, innerTableId, differences);
        continue;
      }
      keptCount += 1;
      // The object goes before what is in it, once it is known whether that changed.
      const entryPosition = differences.changed.length;
      const hasInnerDifference = compareObjectLists(
        objectBefore,
        object,
        innerTableId,
        differences,
      );
      const changes = fieldChanges(objectBefore, object);
      if (kind === "table") {
        // Only a table's columns have an order that means something.
        const orderBefore = sharedIds(objectBefore.columns, object.columns);
        const orderAfter = sharedIds(object.columns, objectBefore.columns);
        if (!isSameJson(orderBefore, orderAfter)) {
          changes.push({ field: "column_order", before: orderBefore, after: orderAfter });
        }
      }
      if (hasInnerDifference || changes.length > 0) {
        isDifferent = true;
        differences.changed.splice(entryPosition, 0, { ...entry, changes });
      }
    }
    isDifferent ||= keptCount < objectsBefore.length;
  }
  return isDifferent;
}

/**
 * The fields of one object that differ, in alphabetical order, without looks and without the lists
 * whose objects are compared one by one.
 */
function fieldChanges(before: DocumentObject, after: DocumentObject): FieldChange[] {
  return Object.keys(after)
    .sort()
    .filter(
      (field) =>
        !layoutFields.includes(field) &&
        !objectLists.some(([listName]) => listName === field) &&
        !isSameJson(before[field], after[field]),
    )
    .map((field) => ({ field, before: before[field], after: after[field] }));
}

/** The objects of a list; none when there is no such list. */
function objectsOf(list: unknown): DocumentObject[] {
  return Array.isArray(list) ? (list as DocumentObject[]) : [];
}

/** The ids of the objects in a list that the other list has too, in this list's order. */
function sharedIds(list: unknown, otherList: unknown): string[] {
  const otherIds = new Set(objectsOf(otherList).map((object) => object.id));
  return objectsOf(list)
    .map((object) => object.id)
    .filter((id) => otherIds.has(id));
}

/** Whether two JSON values are equal, whatever the order of an object's keys. */
function isSameJson(first: unknown, second: unknown): boolean {
  if (first === null || second === null || typeof first !== "object") {
    return first === second;
  }
  if (typeof second !== "object" || Array.isArray(first) !== Array.isArray(second)) {
    return false;
  }
  const firstFields = first as Record<string, unknown>;
  const secondFields = second as Record<string, unknown>;
  const fields = Object.keys(firstFields);
  return (
    fields.length === Object.keys(secondFields).length &&
    fields.every(
      (field) => field in secondFields && isSameJson(firstFields[field], secondFields[field]),
    )
  );
}
