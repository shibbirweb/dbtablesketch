// The request registry: one handler per supported request, grouped by area. `hello` reports what
// the registries hold as capabilities, so the UI hides what this core cannot do yet.
import { PROTOCOL_VERSION, type OperationType } from "@dbtablesketch/core-protocol";

import { operationHandlers } from "../operations";
import { editingRequests } from "./editing-requests";
import type { RequestHandlers } from "./request-handler";
import { openFormats, serializeFormats, sessionRequests } from "./session-requests";
import { toolRequests } from "./tool-requests";
import { viewingRequests } from "./viewing-requests";

export const typescriptCoreVersion = "0.1.0";

export const requestHandlers: RequestHandlers = {
  hello: () => ({
    core: "ts",
    core_version: typescriptCoreVersion,
    protocol_version: PROTOCOL_VERSION,
    capabilities: coreCapabilities(),
  }),
  ...sessionRequests,
  ...editingRequests,
  ...viewingRequests,
  ...toolRequests,
};

/**
 * Capabilities (09-core-interface.md, Session requests): every supported request by name,
 * `op:<operation>` per supported operation, and `open:<format>` and `serialize:<format>`.
 */
export function coreCapabilities(): string[] {
  return [
    ...Object.keys(requestHandlers),
    ...(Object.keys(operationHandlers) as OperationType[]).map((operation) => `op:${operation}`),
    ...openFormats.map((format) => `open:${format}`),
    ...serializeFormats.map((format) => `serialize:${format}`),
  ];
}
