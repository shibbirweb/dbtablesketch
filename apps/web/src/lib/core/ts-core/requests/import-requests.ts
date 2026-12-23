// Import requests: `import.parse`, `import.apply` and `import.discard` (09-core-interface.md,
// Import). Parsing changes nothing: the parsed objects wait by import id until they are applied
// or discarded. Applying adds them through `objects.paste` as one undo step (IM-03.3), with
// Keep both (clashing imported tables get `_copy` names) or Override existing (the clashing
// tables are deleted first in the same step); nothing outside the import is removed (IM-03.2).
// The groups and enums of our own files clash too (IM-11.2, D7 of the import-into-diagram plan).
import type { Diagram, Id, Operation, RequestResult } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { indexEntryFor } from "../geometry";
import { convertImport, dialectNames } from "../import/convert-import";
import type { ParsedImport } from "../import/importer";
import { linksToDiagram } from "../import/links-to-diagram";
import {
  checkImportRequest,
  firstImportPosition,
  parseImport,
  sortedByLine,
} from "../import/parse-import";
import { requirePosition } from "../operations/table-operations";
import { runOperations } from "../run-operations";
import { nameKey } from "../validation/validation-rule";
import type { RequestHandlers } from "./request-handler";

/** The space between the existing objects and an imported block (IM-05.6). */
const importGap = 80;

type NamedObject = { id: Id; name: string; schema_id?: Id | null };
type NamedSchemas = readonly { id: Id; name: string }[];

/** `schema.name` keys of tables, enums or groups (which have no schema): how clashes are found. */
function nameKeysOf(objects: readonly NamedObject[], schemas: NamedSchemas): string[] {
  const schemaNames = new Map(schemas.map((namespace) => [namespace.id, namespace.name]));
  return objects.map(
    ({ name, schema_id: schemaId }) =>
      `${nameKey(schemaId ? (schemaNames.get(schemaId) ?? "") : "")}.${nameKey(name)}`,
  );
}

type ClashKind = "tables" | "enums" | "groups";

/** The kinds whose names can clash: groups and enums only for our own files. */
function canClash(parsed: ParsedImport, kind: ClashKind): boolean {
  return kind === "tables" || parsed.format === "dbtablesketch";
}

/** Imported names of a kind that already exist in the diagram (IM-03.1, IM-11.2). */
function conflictsOf(document: Diagram, parsed: ParsedImport, kind: ClashKind): string[] {
  if (!canClash(parsed, kind)) {
    return [];
  }
  const imported = parsed.payload.schema;
  const existing = new Set(nameKeysOf(document.schema[kind], document.schema.schemas));
  const keys = nameKeysOf(imported[kind], imported.schemas);
  const names = new Map(imported[kind].map(({ name }, position) => [keys[position]!, name]));
  return [...names].filter(([key]) => existing.has(key)).map(([, name]) => name);
}

/** Ids of the diagram's objects whose names the import takes over (Override existing). */
function overriddenIds(document: Diagram, parsed: ParsedImport, kind: ClashKind): Id[] {
  if (!canClash(parsed, kind)) {
    return [];
  }
  const imported = parsed.payload.schema;
  const importedKeys = new Set(nameKeysOf(imported[kind], imported.schemas));
  const keys = nameKeysOf(document.schema[kind], document.schema.schemas);
  return document.schema[kind]
    .filter((_object, position) => importedKeys.has(keys[position]!))
    .map(({ id }) => id);
}

/**
 * Override of an enum: it takes the file's values and comment and keeps its id, so the columns
 * that use it stay whole (D8), and the paste joins it.
 */
function enumOverrides(document: Diagram, parsed: ParsedImport): Operation[] {
  if (!canClash(parsed, "enums")) {
    return [];
  }
  const imported = parsed.payload.schema;
  const importedKeys = nameKeysOf(imported.enums, imported.schemas);
  const existingKeys = nameKeysOf(document.schema.enums, document.schema.schemas);
  return imported.enums.flatMap(({ values, comment }, position) => {
    const existing = document.schema.enums[existingKeys.indexOf(importedKeys[position]!)];
    return existing
      ? [{ op: "enum.update" as const, id: existing.id, set: { values, comment } }]
      : [];
  });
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
    return firstImportPosition;
  }
  return {
    x: Math.max(...entries.map((entry) => entry.x + entry.w)) + importGap,
    y: Math.min(...entries.map((entry) => entry.y)),
  };
}

/** What the import adds; the links to tables on the canvas count as relationships (IM-13). */
function statsOf(parsed: ParsedImport, linkCount: number): RequestResult<"import.parse">["stats"] {
  const schema = parsed.payload.schema;
  return {
    tables: schema.tables.length,
    columns: schema.tables.reduce((total, table) => total + table.columns.length, 0),
    relationships: schema.relationships.length + linkCount,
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
  "import.parse": async (payload, state) => {
    const { document } = state.requireDocument();
    const bytes = checkImportRequest(payload, "import.parse");
    const read = await parseImport(state, payload, bytes, document.dialect);
    // The diagram may have changed while the input was parsed, so clashes are found now.
    const current = state.requireDocument().document;
    const { parsed, warnings: typeWarnings } = convertImport(read, current, state.makeId);
    const { links, warnings: linkWarnings } = linksToDiagram(current, parsed);
    const parseWarnings = sortedByLine([...parsed.warnings, ...linkWarnings, ...typeWarnings]);
    const warnings =
      parsed.dialect === current.dialect
        ? parseWarnings
        : [
            {
              line: null,
              message: `The input is ${dialectNames[parsed.dialect]} and the diagram is ${dialectNames[current.dialect]}; column types are kept as written`,
            },
            ...parseWarnings,
          ];
    const importId = state.makeId();
    state.imports.set(importId, parsed);
    return {
      import_id: importId,
      format: parsed.format,
      dialect: read.dialect,
      stats: statsOf(parsed, links.length),
      warnings,
      skipped: parsed.skipped,
      conflicts: conflictsOf(current, parsed, "tables"),
      conflicting_groups: conflictsOf(current, parsed, "groups"),
      conflicting_enums: conflictsOf(current, parsed, "enums"),
    };
  },
  "import.apply": (payload, state) => {
    const document = state.requireEditableDocument("import.apply");
    const read = requireImport(state, payload.import_id);
    if (payload.on_conflict !== "keep_both" && payload.on_conflict !== "override") {
      throw new CoreFailure("invalid_request", "on_conflict must be keep_both or override");
    }
    // Converted again: the diagram's dialect may have changed since the input was parsed.
    const { parsed } = convertImport(read, document, state.makeId);
    const isOverride = payload.on_conflict === "override";
    const overridden = isOverride
      ? [...overriddenIds(document, parsed, "tables"), ...overriddenIds(document, parsed, "groups")]
      : [];
    const renamesClashes =
      !isOverride &&
      (["groups", "enums"] as const).some((kind) => conflictsOf(document, parsed, kind).length > 0);
    const leaveOut = new Set(overridden);
    const position =
      requirePosition(payload.position, "import.apply") ?? positionBeside(document, leaveOut);
    // Found again: the diagram may have changed since the input was parsed.
    const { links } = linksToDiagram(document, parsed, leaveOut);
    const operations: Operation[] = [
      ...(overridden.length > 0 ? [{ op: "objects.delete" as const, ids: overridden }] : []),
      ...(isOverride ? enumOverrides(document, parsed) : []),
      {
        op: "objects.paste",
        json: JSON.stringify(parsed.payload),
        position,
        ...(renamesClashes ? { renames_clashes: true } : {}),
        ...(links.length > 0 ? { links_to_diagram: links } : {}),
      },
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
