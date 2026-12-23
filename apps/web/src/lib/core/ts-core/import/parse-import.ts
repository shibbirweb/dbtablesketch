// Reading an input with the importer registry, shared by `import.parse` and by `open` of a
// format other than our own (09-core-interface.md, Import and Session requests). The size limit
// is checked before any parsing (IM-06.2); the parse runs as a job with progress and cancel.
import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { runJob } from "../core-job";
import type { CoreState } from "../core-state";
import { isDialect } from "../field-checks";
import { detectImporter, importerFor, largestImportBytes } from "./index";
import type { ParsedImport } from "./importer";

/** Where an import goes in an empty diagram: near the top left, not on the origin (IM-05.6). */
export const firstImportPosition = { x: 80, y: 80 };

/**
 * The input as text, without its byte order mark: UTF-8, or UTF-16 when it starts with the mark of
 * one, as the scripts SQL Server Management Studio saves can.
 */
export function textOf(bytes: ArrayBuffer): string {
  const [first, second] = new Uint8Array(bytes.slice(0, 2));
  let encoding = "utf-8";
  if (first === 0xff && second === 0xfe) {
    encoding = "utf-16le";
  } else if (first === 0xfe && second === 0xff) {
    encoding = "utf-16be";
  }
  return new TextDecoder(encoding).decode(bytes).replace(/^\uFEFF/, "");
}

export type ImportRequest = {
  bytes: unknown;
  format?: unknown;
  dialect?: unknown;
};

/** Checks the request before any work, so a bad one fails at once without starting a job. */
export function checkImportRequest(request: ImportRequest, requestType: string): ArrayBuffer {
  if (!(request.bytes instanceof ArrayBuffer)) {
    throw new CoreFailure(
      "invalid_request",
      `${requestType} needs the input's bytes as an ArrayBuffer`,
    );
  }
  if (request.bytes.byteLength > largestImportBytes) {
    throw new CoreFailure(
      "too_large",
      `The input is over the ${largestImportBytes / (1024 * 1024)} MB import limit`,
      { bytes: request.bytes.byteLength, limit: largestImportBytes },
    );
  }
  if (request.dialect !== undefined && !isDialect(request.dialect)) {
    throw new CoreFailure("invalid_request", `Unknown dialect ${String(request.dialect)}`);
  }
  return request.bytes;
}

/** Log entries in line order; the ones without a line go last. */
export function sortedByLine<Entry extends { line: number | null }>(entries: Entry[]): Entry[] {
  return [...entries].sort(
    (first, second) =>
      (first.line ?? Number.MAX_SAFE_INTEGER) - (second.line ?? Number.MAX_SAFE_INTEGER),
  );
}

/** Parses an input as a job: the first progress event comes before any parsing. */
export function parseImport(
  state: CoreState,
  request: ImportRequest,
  bytes: ArrayBuffer,
  diagramDialect: Dialect | null,
): Promise<ParsedImport> {
  const text = textOf(bytes);
  const format = request.format as InputFormat | undefined;
  const importer = format === undefined ? detectImporter(text) : importerFor(format);
  if (!importer) {
    throw format === undefined
      ? new CoreFailure("parse_error", "The format of this input could not be recognized")
      : new CoreFailure("unsupported", `This core cannot import ${String(format)} yet`, { format });
  }
  return runJob(state, "Import", async (job) => {
    await job.report(0, 1);
    const parsed = await importer.parse(
      { text, bytes, dialect: (request.dialect as Dialect | undefined) ?? null, diagramDialect },
      job,
    );
    job.failWhenStopped();
    job.announceDone();
    return {
      ...parsed,
      warnings: sortedByLine(parsed.warnings),
      skipped: sortedByLine(parsed.skipped),
    };
  });
}
