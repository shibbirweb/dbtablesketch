// Tool requests: the type catalog and the clipboard (09-core-interface.md, Tools).
import type { Dialect } from "@dbtablesketch/core-protocol";

import { buildClipboard } from "../clipboard";
import { CoreFailure } from "../core-failure";
import { writeDbml } from "../dbml/write-dbml";
import { typeCatalog } from "../type-catalog";
import type { RequestHandlers } from "./request-handler";

const dialects: readonly Dialect[] = ["mysql", "mariadb", "postgresql", "sqlserver", "sqlite"];

export const toolRequests: RequestHandlers = {
  "catalog.get": (payload) => {
    if (!dialects.includes(payload.dialect)) {
      throw new CoreFailure("invalid_request", `dialect must be one of ${dialects.join(", ")}`);
    }
    return typeCatalog(payload.dialect);
  },
  "clipboard.copy": (payload, state) => {
    const { document } = state.requireDocument();
    const clipboard = buildClipboard(document, payload.ids);
    return { json: JSON.stringify(clipboard), dbml: writeDbml(clipboard.schema) };
  },
};
