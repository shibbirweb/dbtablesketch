// How the conformance harness (and later CoreClient) talks to a core: raw messages over a
// Transport. In Phase 0 the transport calls the core in-process; in Phase 1 it posts to a
// real Web Worker (12-phase-0.md, W7).
import type { CoreMessage, RequestMessage } from "../src/envelope";

export interface Transport {
  send(message: RequestMessage): void;
  onMessage(listener: (message: CoreMessage) => void): () => void;
  close(): void;
}

/** A core seen from inside its worker: it receives requests and posts messages back. */
export type CoreHandler = (message: RequestMessage, post: (message: CoreMessage) => void) => void;

/**
 * Calls the core in the same thread, but asynchronously and with every message structured
 * cloned, the way a Web Worker boundary behaves, so timing and copying match the real thing.
 */
export function inProcessTransport(core: CoreHandler): Transport {
  const listeners = new Set<(message: CoreMessage) => void>();
  let closed = false;
  const post = (message: CoreMessage) => {
    const copy = structuredClone(message);
    queueMicrotask(() => {
      if (!closed) {
        for (const listener of listeners) {
          listener(copy);
        }
      }
    });
  };
  return {
    send(message) {
      const copy = structuredClone(message);
      queueMicrotask(() => {
        if (!closed) {
          core(copy, post);
        }
      });
    },
    onMessage(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() {
      closed = true;
      listeners.clear();
    },
  };
}
