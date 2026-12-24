// Tool requests: the type catalog, auto layout, the clipboard and the difference
// of two files (09-core-interface.md, Tools).
import type { Dialect } from "@dbtablesketch/core-protocol";

import { autoLayoutOperations, requireSnapStep } from "../auto-layout";
import { buildClipboard } from "../clipboard";
import { CoreFailure } from "../core-failure";
import { writeDbml } from "../dbml/write-dbml";
import { diffFiles } from "../document-diff";
import { typeCatalog } from "../type-catalog";
import { applyAsOneStep } from "./editing-requests";
import type { RequestHandlers } from "./request-handler";

const dialects: readonly Dialect[] = ["mysql", "mariadb", "postgresql", "sqlserver", "sqlite"];

export const toolRequests: RequestHandlers = {
  "catalog.get": (payload) => {
    if (!dialects.includes(payload.dialect)) {
      throw new CoreFailure("invalid_request", `dialect must be one of ${dialects.join(", ")}`);
    }
    return typeCatalog(payload.dialect);
  },
  /**
   * Reset all positions (CV-05.2): the whole diagram laid out by relationships, locked tables
   * left where they are, every line back on its automatic route, as one undo step.
   */
  "layout.auto": (payload, state) => {
    const document = state.requireEditableDocument("layout.auto");
    if (payload.scope !== "all") {
      throw new CoreFailure(
        "unsupported",
        "layout.auto lays out the whole diagram only (scope all)",
      );
    }
    if (typeof payload.label !== "string") {
      throw new CoreFailure("invalid_request", "layout.auto needs a label for the undo history");
    }
    const snapStep = requireSnapStep(payload.snap_step);
    const operations = autoLayoutOperations(document, state.view, snapStep);
    if (operations.length > 0) {
      applyAsOneStep(state, document, payload.label, null, operations);
    }
    return { revision: state.revision };
  },
  "clipboard.copy": (payload, state) => {
    const { document } = state.requireDocument();
    const clipboard = buildClipboard(document, payload.ids);
    return { json: JSON.stringify(clipboard), dbml: writeDbml(clipboard.schema) };
  },
  // Needs no open document and leaves the open one, its history and its revision as they are.
  diff: (payload) => diffFiles(payload.base, payload.other),
};
