// Import requests: `import.parse`, `import.apply` and `import.discard` (09-core-interface.md,
// Import). Parsing changes nothing: the parsed objects wait by import id until they are applied
// or discarded. Applying adds them through `objects.paste` as one undo step (IM-03.3), with
// Keep both (clashing imported tables get `_copy` names) or Override existing (the clashing
// tables are deleted first in the same step); nothing outside the import is removed (IM-03.2).
import type { Diagram, Id, Operation, RequestResult } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { isDialect } from "../field-checks";
import { indexEntryFor } from "../geometry";
import { detectImporter, importerFor, largestImportBytes } from "../import";
import type { ParsedImport } from "../import/importer";
import { requirePosition } from "../operations/table-operations";
import { runOperations } from "../run-operations";
import { nameKey } from "../validation/validation-rule";
import type { RequestHandlers } from "./request-handler";

/** The space between the existing objects and an imported block (IM-05.6). */
const importGap = 80;
/** Where an import goes in an empty diagram: near the top left, not on the origin. */
const emptyDiagramPosition = { x: 80, y: 80 };

function textOf(bytes: ArrayBuffer): string {
  return new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
}

/** `schema.table`, by name, the way table name clashes are found. */
function qualifiedTableNames(
  tables: readonly { name: string; schema_id: Id | null }[],
  schemas: readonly { id: Id; name: string }[],
): Map<string, string> {
  const schemaNames = new Map(schemas.map((namespace) => [namespace.id, namespace.name]));
  return new Map(
    tables.map((table) => [
      `${nameKey(table.schema_id ? (schemaNames.get(table.schema_id) ?? "") : "")}.${nameKey(table.name)}`,
      table.name,
    ]),
  );
}

/** Imported table names that already exist in the diagram (IM-03.1). */
function conflictsOf(document: Diagram, parsed: ParsedImport): string[] {
  const existing = qualifiedTableNames(document.schema.tables, document.schema.schemas);
  const imported = qualifiedTableNames(parsed.payload.schema.tables, parsed.payload.schema.schemas);
  return [...imported].filter(([key]) => existing.has(key)).map(([, tableName]) => tableName);
}

/** Ids of the diagram's tables whose names the import takes over (Override existing). */
function overriddenTableIds(document: Diagram, parsed: ParsedImport): Id[] {
  const imported = qualifiedTableNames(parsed.payload.schema.tables, parsed.payload.schema.schemas);
  const schemaNames = new Map(document.schema.schemas.map((namespace) => [namespace.id, namespace.name]));
  return document.schema.tables
    .filter((table) =>
      imported.has(
        `${nameKey(table.schema_id ? (schemaNames.get(table.schema_id) ?? "") : "")}.${nameKey(table.name)}`,
      ),
    )
    .map((table) => table.id);
}

/**
 * Where an import goes when the UI gives no position (IM-05.6): one block to the right of
 * everything on the canvas, level with its top; in an empty diagram, near the top left.
 */
function positionBeside(document: Diagram, leaveOut: ReadonlySet<Id>): { x: number; y: number } {
  const entries = [
    ...document.schema.tables.map((table) => table.id),
    ...document.schema.groups.map((group) => group.id),
    ...document.schema.notes.map((note) => note.id),
  ]
    .filter((id) => !leaveOut.has(id))
    .map((id) => indexEntryFor(document, id))
    .filter((entry) => entry !== null);
  if (entries.length === 0) {
    return emptyDiagramPosition;
  }
  return {
    x: Math.max(...entries.map((entry) => entry.x + entry.w)) + importGap,
    y: Math.min(...entries.map((entry) => entry.y)),
  };
}

function statsOf(parsed: ParsedImport): RequestResult<"import.parse">["stats"] {
  const schema = parsed.payload.schema;
  return {
    tables: schema.tables.length,
    columns: schema.tables.reduce((total, table) => total + table.columns.length, 0),
    relationships: schema.relationships.length,
    indexes: schema.tables.reduce((total, table) => total + table.indexes.length, 0),
    groups: schema.groups.length,
    notes: schema.notes.length,
  };
}

function requireImport(state: { imports: Map<string, ParsedImport> }, importId: unknown) {
  const parsed = typeof importId === "string" ? state.imports.get(importId) : undefined;
  if (!parsed) {
    throw new CoreFailure("not_found", `No parsed import ${String(importId)}`, {
      import_id: importId,
    });
  }
  return parsed;
}

export const importRequests: RequestHandlers = {
  "import.parse": (payload, state) => {
    const { document } = state.requireDocument();
    if (!(payload.bytes instanceof ArrayBuffer)) {
      throw new CoreFailure("invalid_request", "import.parse needs the input's bytes as an ArrayBuffer");
    }
    if (payload.bytes.byteLength > largestImportBytes) {
      throw new CoreFailure(
        "too_large",
        `The input is over the ${largestImportBytes / (1024 * 1024)} MB import limit`,
        { bytes: payload.bytes.byteLength, limit: largestImportBytes },
      );
    }
    if (payload.dialect !== undefined && !isDialect(payload.dialect)) {
      throw new CoreFailure("invalid_request", `Unknown dialect ${String(payload.dialect)}`);
    }
    const text = textOf(payload.bytes);
    const importer =
      payload.format === undefined ? detectImporter(text) : importerFor(payload.format);
    if (!importer) {
      throw payload.format === undefined
        ? new CoreFailure("parse_error", "The format of this input could not be recognized")
        : new CoreFailure("unsupported", `This core cannot import ${payload.format} yet`, {
            format: payload.format,
          });
    }
    const parsed = importer.parse({
      text,
      bytes: payload.bytes,
      dialect: payload.dialect ?? document.dialect,
    });
    const importId = state.makeId();
    state.imports.set(importId, parsed);
    return {
      import_id: importId,
      format: parsed.format,
      stats: statsOf(parsed),
      warnings: parsed.warnings,
      skipped: parsed.skipped,
      conflicts: conflictsOf(document, parsed),
    };
  },
  "import.apply": (payload, state) => {
    const document = state.requireEditableDocument("import.apply");
    const parsed = requireImport(state, payload.import_id);
    if (payload.on_conflict !== "keep_both" && payload.on_conflict !== "override") {
      throw new CoreFailure("invalid_request", "on_conflict must be keep_both or override");
    }
    const overridden =
      payload.on_conflict === "override" ? overriddenTableIds(document, parsed) : [];
    const position =
      requirePosition(payload.position, "import.apply") ??
      positionBeside(document, new Set(overridden));
    const operations: Operation[] = [
      ...(overridden.length > 0 ? [{ op: "objects.delete" as const, ids: overridden }] : []),
      { op: "objects.paste", json: JSON.stringify(parsed.payload), position },
    ];
    const { undoSteps, change, createdIds } = runOperations(document, operations, state.makeId);
    state.history.record({
      label: "Import",
      mergeKey: null,
      operations: structuredClone(operations),
      undoSteps,
      createdIds,
      touched: [...change.touched],
      schemaChanged: change.schemaChanged,
    });
    state.commitChange(change.touched, change.schemaChanged);
    state.imports.delete(payload.import_id);
    return { revision: state.revision, created_ids: createdIds };
  },
  "import.discard": (payload, state) => {
    requireImport(state, payload.import_id);
    state.imports.delete(payload.import_id);
    return {};
  },
};
