// The Transport to a core in a Web Worker (09-core-interface.md, Pieces). File bytes are moved
// to the worker, not copied, so the caller's ArrayBuffer is empty afterwards.
import type { CoreMessage } from "@dbtablesketch/core-protocol";
import type { Transport } from "@dbtablesketch/core-protocol/conformance";

import { transferablesOf } from "./transferables";

import { measured } from "#lib/state/measured.ts";

export type WorkerTransport = Transport & {
  /** Called when the worker fails (an uncaught error or a message it cannot read). */
  onFailure(listener: (problem: string) => void): () => void;
};

export function workerTransport(worker: Worker): WorkerTransport {
  const failureListeners = new Set<(problem: string) => void>();
  const reportFailure = (problem: string) => {
    for (const listener of failureListeners) {
      listener(problem);
    }
  };
  const onError = (event: ErrorEvent) => {
    reportFailure(event.message || "The core worker stopped with an error");
  };
  const onMessageError = () => {
    reportFailure("The core worker sent a message that could not be read");
  };
  worker.addEventListener("error", onError);
  worker.addEventListener("messageerror", onMessageError);
  return {
    send(message) {
      worker.postMessage(message, transferablesOf(message.payload));
    },
    onMessage(listener) {
      const onWorkerMessage = (event: MessageEvent<CoreMessage>) => {
        const message = measured("reading the message", () => event.data);
        const name = "event" in message ? message.event : "answer";
        measured(`hearing ${name}`, () => listener(message));
      };
      worker.addEventListener("message", onWorkerMessage);
      return () => worker.removeEventListener("message", onWorkerMessage);
    },
    onFailure(listener) {
      failureListeners.add(listener);
      return () => failureListeners.delete(listener);
    },
    close() {
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onMessageError);
      failureListeners.clear();
      worker.terminate();
    },
  };
}
