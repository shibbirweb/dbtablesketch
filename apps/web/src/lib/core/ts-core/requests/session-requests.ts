// Session requests: new, open, close, serialize, stats and cancel (09-core-interface.md). Files
// are read and written by @dbtablesketch/file-format, so the core and the app agree on the format.
import type { FileProblemCode } from "@dbtablesketch/file-format";
import { readDiagramFile, writeDiagramFile } from "@dbtablesketch/file-format";
import type { ErrorCode } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { checkSettings, newDiagram } from "../defaults";
import { isDialect } from "../field-checks";
import { newUuidV7 } from "../ids";
import type { RequestHandlers } from "./request-handler";

const fileProblemErrors: Record<FileProblemCode, ErrorCode> = {
  not_json: "parse_error",
  not_a_diagram: "unsupported",
  invalid_version: "parse_error",
  missing_upgrade: "unsupported",
  invalid_document: "parse_error",
  unreadable_newer_version: "unsupported",
};

/** The formats `open` reads; SQL, DBML and Rails join with import (CR-02.1). */
export const openFormats = ["dbtablesketch"] as const;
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
    if (payload.format !== undefined && payload.format !== "dbtablesketch") {
      throw new CoreFailure("unsupported", `This core cannot open ${payload.format} files yet`, {
        format: payload.format,
      });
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
    return {
      // The TypeScript core has no WASM memory; the Rust core reports its linear memory here.
      wasm_memory_bytes: 0,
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
      read_only: readOnly,
      tables: schema.tables.length,
      columns: schema.tables.reduce((sum, table) => sum + table.columns.length, 0),
      relationships: schema.relationships.length,
      groups: schema.groups.length,
      notes: schema.notes.length,
    };
  },
  cancel: (payload) => {
    throw new CoreFailure("not_found", `No running job ${String(payload.job_id)}`, {
      job_id: payload.job_id,
    });
  },
};
