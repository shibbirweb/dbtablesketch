// A Transport (packages/core-protocol/conformance/transport.ts) to a core running as a child
// process that speaks the protocol over standard input and output, one JSON message per line:
// the native Rust core's harness binary. JSON cannot hold ArrayBuffers, so file bytes travel as
// `{ "$bytes": "<base64>" }` both ways.
import type { CoreMessage, RequestMessage } from "../../../packages/core-protocol/src/envelope";
import type { Transport } from "../../../packages/core-protocol/conformance/transport";

const bytesMarker = "$bytes";

/** A copy of a message with every ArrayBuffer or typed array as `{ "$bytes": "<base64>" }`. */
export function encodeBytes(value: unknown): unknown {
  if (value instanceof ArrayBuffer) {
    return { [bytesMarker]: Buffer.from(value).toString("base64") };
  }
  if (ArrayBuffer.isView(value)) {
    const view = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    return { [bytesMarker]: view.toString("base64") };
  }
  if (Array.isArray(value)) {
    return value.map(encodeBytes);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, field]) => [key, encodeBytes(field)]),
    );
  }
  return value;
}

/** A copy of a message with every `{ "$bytes": "<base64>" }` as an ArrayBuffer. */
export function decodeBytes(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(decodeBytes);
  }
  if (value !== null && typeof value === "object") {
    const fields = Object.entries(value);
    const [onlyField] = fields;
    if (fields.length === 1 && onlyField?.[0] === bytesMarker && typeof onlyField[1] === "string") {
      const bytes = Buffer.from(onlyField[1], "base64");
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }
    return Object.fromEntries(fields.map(([key, field]) => [key, decodeBytes(field)]));
  }
  return value;
}

/** Starts `command` and talks to it over its standard input and output; `close` ends it. */
export function processTransport(command: string[]): Transport {
  const child = Bun.spawn(command, { stdin: "pipe", stdout: "pipe", stderr: "inherit" });
  const listeners = new Set<(message: CoreMessage) => void>();
  let closed = false;

  const deliver = (line: string) => {
    if (closed || line.trim() === "") {
      return;
    }
    const message = decodeBytes(JSON.parse(line)) as CoreMessage;
    for (const listener of listeners) {
      listener(message);
    }
  };

  void (async () => {
    const decoder = new TextDecoder();
    let buffered = "";
    for await (const chunk of child.stdout) {
      buffered += decoder.decode(chunk, { stream: true });
      let newline = buffered.indexOf("\n");
      while (newline >= 0) {
        deliver(buffered.slice(0, newline));
        buffered = buffered.slice(newline + 1);
        newline = buffered.indexOf("\n");
      }
    }
  })();

  return {
    send(message: RequestMessage) {
      if (closed) {
        return;
      }
      child.stdin.write(`${JSON.stringify(encodeBytes(message))}\n`);
      void child.stdin.flush();
    },
    onMessage(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() {
      closed = true;
      listeners.clear();
      void child.stdin.end();
      child.kill();
    },
  };
}
