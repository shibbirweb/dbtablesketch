// Tool requests: the clipboard (09-core-interface.md, Tools).
import { buildClipboard } from "../clipboard";
import { writeDbml } from "../dbml/write-dbml";
import type { RequestHandlers } from "./request-handler";

export const toolRequests: RequestHandlers = {
  "clipboard.copy": (payload, state) => {
    const { document } = state.requireDocument();
    const clipboard = buildClipboard(document, payload.ids);
    return { json: JSON.stringify(clipboard), dbml: writeDbml(clipboard.schema) };
  },
};
