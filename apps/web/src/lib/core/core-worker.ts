// The TypeScript core in a Web Worker (09-core-interface.md, Pieces), for tests only: the app runs
// the Rust core (wasm-core-worker.ts) behind the same messages, and this worker is not in the app
// build (CR-04.12).
//
// The worker's own messages reach one core. A `{ corePort }` message starts another core, with no
// document and nothing shared with the others, behind that MessagePort: the conformance suite
// gives every check a new core this way without starting a worker (and compiling the file
// format's schema in it) more than a hundred times.
import type { CoreMessage, RequestMessage } from "@dbtablesketch/core-protocol";

import { transferablesOf } from "./transferables";
import { createTypescriptCore } from "./ts-core";

/** Asks the worker for one more core, which talks through `corePort`. */
export type CorePortMessage = { corePort: MessagePort };

// The build fills in the app version (vite.config.ts); tests run this file without a build.
const appVersion = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";

/** What a core answers through: the worker itself, or the port of one more core. */
type MessageTarget = {
  postMessage(message: CoreMessage, options: { transfer: ArrayBuffer[] }): void;
};

/** A new core that answers through `target`. */
function startCore(target: MessageTarget): (request: RequestMessage) => void {
  const core = createTypescriptCore({ appVersion });
  return (request) =>
    core(request, (message) => {
      target.postMessage(message, {
        transfer: transferablesOf("result" in message ? message.result : undefined),
      });
    });
}

const answer = startCore(self);

self.addEventListener("message", (event: MessageEvent<RequestMessage | CorePortMessage>) => {
  if (!("corePort" in event.data)) {
    answer(event.data);
    return;
  }
  const port = event.data.corePort;
  const answerOnPort = startCore(port);
  port.onmessage = (portEvent: MessageEvent<RequestMessage>) => answerOnPort(portEvent.data);
});
