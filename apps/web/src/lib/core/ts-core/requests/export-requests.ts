// The `export` request (09-core-interface.md, Export): the scope is cut first (EX-01.2), then the
// format's exporter writes it. Read-only diagrams export too (CR-06.3). The output travels as
// bytes, transferred to the UI rather than copied: a text as UTF-8, several files as one zip.
import type { RequestResult } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { exporterFor } from "../export";
import { scopedDocument } from "../export/export-scope";
import type { ExportOutput } from "../export/exporter";
import { zipMimeType, zipOf } from "../export/zip-file";
import { isRecord } from "../field-checks";
import type { RequestHandlers } from "./request-handler";

/** The answer to `export`: the bytes of the text, or of a zip of the files. */
export function exportResult(output: ExportOutput, exportedAt: number): RequestResult<"export"> {
  const { filename, mime, content } = output;
  if (typeof content === "string") {
    return { filename, mime, bytes: new TextEncoder().encode(content).buffer as ArrayBuffer };
  }
  return { filename, mime: zipMimeType, bytes: zipOf(content, exportedAt).buffer };
}

export const exportRequests: RequestHandlers = {
  export: (payload, state) => {
    const { document } = state.requireDocument();
    const exporter = exporterFor(payload.format);
    if (!exporter) {
      throw new CoreFailure(
        "unsupported",
        `This core cannot export ${String(payload.format)} yet`,
        {
          format: payload.format,
        },
      );
    }
    const options = payload.options ?? {};
    if (!isRecord(options)) {
      throw new CoreFailure("invalid_request", "export options must be an object");
    }
    const exportedAt = state.options.now().getTime();
    const output = exporter.write({
      document: scopedDocument(document, payload.scope),
      wholeDocument: document,
      options,
      exportedAt,
    });
    return exportResult(output, exportedAt);
  },
};
