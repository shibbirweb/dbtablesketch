// Session requests: new, open, close, serialize, stats and cancel (09-core-interface.md). Files
// are read and written by @dbtablesketch/file-format, so the core and the app agree on the format;
// `open` of SQL makes a new diagram through the importer registry. `cancel` stops a running job.
import type { FileProblemCode } from "@dbtablesketch/file-format";
import { readDiagramFile, writeDiagramFile } from "@dbtablesketch/file-format";
import type { ErrorCode, InputFormat, RequestResult } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import type { CoreState } from "../core-state";
import { checkSettings, newDiagram } from "../defaults";
import { isDialect } from "../field-checks";
import { newUuidV7 } from "../ids";
import { detectImporter } from "../import";
import { layOutImport } from "../import/import-placement";
import { linksToDiagram } from "../import/links-to-diagram";
import {
  checkImportRequest,
  firstImportPosition,
  parseImport,
  sortedByLine,
  textOf,
} from "../import/parse-import";
import { runOperations } from "../run-operations";
import type { RequestHandlers } from "./request-handler";

/** `performance.memory` is Chromium only and not in the standard types. */
type PerformanceWithMemory = Performance & { memory?: { usedJSHeapSize: number } };

const fileProblemErrors: Record<FileProblemCode, ErrorCode> = {
  not_json: "parse_error",
  not_a_diagram: "unsupported",
  invalid_version: "parse_error",
  missing_upgrade: "unsupported",
  invalid_document: "parse_error",
  unreadable_newer_version: "unsupported",
};

/** The formats `open` reads; DBML joins with its importer (CR-02.1). */
export const openFormats = ["dbtablesketch", "sql", "rails"] as const;

/** Our own files (and anything that looks like JSON) open as diagrams; other text is detected. */
function detectOpenFormat(bytes: ArrayBuffer): InputFormat {
  const text = textOf(bytes);
  if (text.trimStart().startsWith("{")) {
    return "dbtablesketch";
  }
  return detectImporter(text)?.format ?? "dbtablesketch";
}

/** A new diagram made from another format (SQL, Rails), named after the file when the UI gives a name. */
async function openImported(
  state: CoreState,
  bytes: ArrayBuffer,
  format: InputFormat,
  name: string | undefined,
): Promise<RequestResult<"open">> {
  checkImportRequest({ bytes }, "open");
  const parsed = await parseImport(state, { bytes, format }, bytes, null);
  const now = state.options.now();
  const document = newDiagram({
    id: newUuidV7(now.getTime()),
    name: name ?? "Imported diagram",
    dialect: parsed.dialect,
    settings: {},
    now: now.toISOString(),
    appVersion: state.options.appVersion,
  });
  const laidOut = layOutImport(parsed, state.view, null);
  const outsideWarnings = linksToDiagram(document, parsed).warnings;
  runOperations(
    document,
    [{ op: "objects.paste", json: JSON.stringify(laidOut.payload), position: firstImportPosition }],
    state.makeId,
  );
  state.replaceDocument({ document, readOnly: false });
  // The new diagram has no other tables, so every foreign key to one is a warning (IM-13.2).
  const warnings = sortedByLine([...parsed.warnings, ...outsideWarnings]);
  const lineText = (line: number | null) => (line === null ? "" : `Line ${line}: `);
  return {
    document_id: document.id,
    warnings: [
      ...warnings.map((warning) => `${lineText(warning.line)}${warning.message}`),
      ...parsed.skipped.map((skipped) => `${lineText(skipped.line)}skipped ${skipped.statement}`),
    ],
    read_only: false,
  };
}
export const serializeFormats = ["dbtablesketch"] as const;

export const sessionRequests: RequestHandlers = {
  new: (payload, state) => {
    if (typeof payload.name !== "string") {
      throw new CoreFailure("invalid_request", "new needs a diagram name");
    }
    if (!isDialect(payload.dialect)) {
      throw new CoreFailure("invalid_request", `Unknown dialect ${String(payload.dialect)}`);
    }
    const settings = payload.settings === undefined ? {} : checkSettings(payload.settings, "new");
    const now = state.options.now();
    const document = newDiagram({
      id: newUuidV7(now.getTime()),
      name: payload.name,
      dialect: payload.dialect,
      settings,
      now: now.toISOString(),
      appVersion: state.options.appVersion,
    });
    state.replaceDocument({ document, readOnly: false });
    return { document_id: document.id };
  },
  open: (payload, state) => {
    if (!(payload.bytes instanceof ArrayBuffer)) {
      throw new CoreFailure("invalid_request", "open needs the file's bytes as an ArrayBuffer");
    }
    if (payload.name !== undefined && typeof payload.name !== "string") {
      throw new CoreFailure("invalid_request", "open: name must be text");
    }
    const format = payload.format ?? detectOpenFormat(payload.bytes);
    if (format !== "dbtablesketch") {
      if (!(openFormats as readonly string[]).includes(format)) {
        throw new CoreFailure("unsupported", `This core cannot open ${format} files yet`, {
          format,
        });
      }
      return openImported(state, payload.bytes, format, payload.name);
    }
    const read = readDiagramFile(payload.bytes);
    if (!read.ok) {
      throw new CoreFailure(fileProblemErrors[read.problem.code], read.problem.message, {
        problem: read.problem.code,
        problems: read.problem.details,
      });
    }
    state.replaceDocument({ document: read.diagram, readOnly: read.readOnly });
    return { document_id: read.diagram.id, warnings: read.warnings, read_only: read.readOnly };
  },
  close: (_payload, state) => {
    state.replaceDocument(null);
    return {};
  },
  serialize: (payload, state) => {
    if (payload.format !== "dbtablesketch") {
      throw new CoreFailure("unsupported", `serialize cannot write ${String(payload.format)}`);
    }
    if (payload.mark_saved !== undefined && typeof payload.mark_saved !== "boolean") {
      throw new CoreFailure("invalid_request", "mark_saved must be true or false");
    }
    const document = state.requireEditableDocument("serialize");
    let text: string;
    try {
      text = writeDiagramFile(document);
    } catch (error) {
      throw new CoreFailure("internal", (error as Error).message);
    }
    const bytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
    if (payload.mark_saved !== false) {
      state.markSaved();
    }
    return { bytes };
  },
  stats: (_payload, state) => {
    const { document } = state.requireDocument();
    const tables = document.schema.tables;
    // The worker's used JS heap stands in for the core's memory where the browser tells it
    // (Chromium only, D12 and memory-panel D4).
    const heap = (globalThis.performance as PerformanceWithMemory | undefined)?.memory
      ?.usedJSHeapSize;
    return {
      // The TypeScript core has no WASM memory; the Rust core reports its linear memory here.
      wasm_memory_bytes: 0,
      ...(heap === undefined ? {} : { core_heap_bytes: heap }),
      tables: tables.length,
      columns: tables.reduce((sum, table) => sum + table.columns.length, 0),
      relationships: document.schema.relationships.length,
      revision: state.revision,
    };
  },
  "diagram.summary": (_payload, state) => {
    const { document, readOnly } = state.requireDocument();
    const schema = document.schema;
    return {
      document_id: document.id,
      name: document.name,
      dialect: document.dialect,
      relationship_style: document.settings.relationship_style,
      autosave_seconds: document.settings.autosave_seconds,
      comments_collapsed: document.settings.comments_collapsed,
      read_only: readOnly,
      tables: schema.tables.length,
      columns: schema.tables.reduce((sum, table) => sum + table.columns.length, 0),
      relationships: schema.relationships.length,
      groups: schema.groups.length,
      notes: schema.notes.length,
    };
  },
  cancel: (payload, state) => {
    const job = typeof payload.job_id === "string" ? state.jobs.get(payload.job_id) : undefined;
    if (job) {
      job.cancel();
      return {};
    }
    throw new CoreFailure("not_found", `No running job ${String(payload.job_id)}`, {
      job_id: payload.job_id,
    });
  },
};
