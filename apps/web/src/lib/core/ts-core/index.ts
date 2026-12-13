// The temporary TypeScript core (09-core-interface.md, Temporary TypeScript core; decision D14).
// It speaks the same messages as the Rust WASM core that replaced it in the app, runs in a Web
// Worker (../core-worker.ts) in tests only, as the reference the Rust core is compared with
// (CR-04.4, CR-04.12), and is proven by the shared conformance suite (CR-05). Built small and
// plain: it is replaced, not maintained long term.
import {
  PROTOCOL_VERSION,
  requestTypes,
  type CoreMessage,
  type ErrorCode,
  type RequestMessage,
  type RequestType,
} from "@dbtablesketch/core-protocol";
import type { CoreHandler } from "@dbtablesketch/core-protocol/conformance";

import { CoreFailure } from "./core-failure";
import { CoreState, type CoreOptions } from "./core-state";
import { isRecord } from "./field-checks";
import { requestHandlers } from "./requests";
import type { RequestHandler } from "./requests/request-handler";

export type { CoreOptions } from "./core-state";
export { typescriptCoreVersion } from "./requests";

export function createTypescriptCore(options: Partial<CoreOptions> = {}): CoreHandler {
  let post: (message: CoreMessage) => void = () => {};
  const state: CoreState = new CoreState(
    { appVersion: options.appVersion ?? "0.0.0", now: options.now ?? (() => new Date()) },
    (event, payload) => post({ v: PROTOCOL_VERSION, event, revision: state.revision, payload }),
  );
  return (message, postMessage) => {
    post = postMessage;
    handleRequest(message, state, postMessage);
  };
}

function handleRequest(
  message: RequestMessage,
  state: CoreState,
  post: (message: CoreMessage) => void,
): void {
  if (!isRecord(message) || typeof message.id !== "number") {
    post({
      v: PROTOCOL_VERSION,
      event: "log",
      revision: state.revision,
      payload: { level: "error", message: "Dropped a message without a request id" },
    });
    return;
  }
  const fail = (code: ErrorCode, text: string, details?: Record<string, unknown>) =>
    post({
      v: PROTOCOL_VERSION,
      id: message.id,
      ok: false,
      error: details ? { code, message: text, details } : { code, message: text },
    });
  if (message.v !== PROTOCOL_VERSION) {
    fail(
      "invalid_request",
      `Protocol version ${String(message.v)} is not supported; this core speaks ${PROTOCOL_VERSION}`,
    );
    return;
  }
  if (!(requestTypes as readonly string[]).includes(message.type)) {
    fail("invalid_request", `Unknown request type ${String(message.type)}`);
    return;
  }
  const handler = requestHandlers[message.type as RequestType] as
    RequestHandler<RequestType> | undefined;
  if (!handler) {
    fail("unsupported", `This core does not support ${message.type} yet`);
    return;
  }
  if (!isRecord(message.payload)) {
    fail("invalid_request", `${message.type} needs a payload object`);
    return;
  }
  const succeed = (result: unknown) =>
    post({ v: PROTOCOL_VERSION, id: message.id, ok: true, revision: state.revision, result });
  const failWith = (error: unknown) => {
    if (error instanceof CoreFailure) {
      fail(error.code, error.message, error.details);
    } else {
      fail("internal", error instanceof Error ? error.message : String(error));
    }
  };
  try {
    const result = handler(message.payload as never, state);
    // Most requests answer at once; a job (an import) answers when it ends.
    if (result instanceof Promise) {
      result.then(succeed, failWith);
    } else {
      succeed(result);
    }
  } catch (error) {
    failWith(error);
  }
}
