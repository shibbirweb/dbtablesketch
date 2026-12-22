// The `export` request (09-core-interface.md, Export): the scope is cut first (EX-01.2), then the
// format's exporter writes it. Read-only diagrams export too (CR-06.3). The output travels as
// bytes, transferred to the UI rather than copied.
import { CoreFailure } from "../core-failure";
import { exporterFor } from "../export";
import { scopedDocument } from "../export/export-scope";
import { isRecord } from "../field-checks";
import type { RequestHandlers } from "./request-handler";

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
    const output = exporter.write({
      document: scopedDocument(document, payload.scope),
      wholeDocument: document,
      options,
    });
    return {
      filename: output.filename,
      mime: output.mime,
      bytes: new TextEncoder().encode(output.text).buffer as ArrayBuffer,
    };
  },
};
