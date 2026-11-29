// The Web Worker the core runs in (09-core-interface.md, Pieces). Today it hosts the temporary
// TypeScript core; the Rust WASM core takes its place behind the same messages.
import type { RequestMessage } from "@dbtablesketch/core-protocol";

import { transferablesOf } from "./transferables";
import { createTypescriptCore } from "./ts-core";

// The build fills in the app version (vite.config.ts); tests run this file without a build.
const appVersion = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";
const core = createTypescriptCore({ appVersion });

self.addEventListener("message", (event: MessageEvent<RequestMessage>) => {
  core(event.data, (message) => {
    self.postMessage(message, {
      transfer: transferablesOf("result" in message ? message.result : undefined),
    });
  });
});
