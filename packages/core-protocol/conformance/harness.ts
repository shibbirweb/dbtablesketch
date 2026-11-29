// The conformance harness: drives a core only through messages over a Transport and reports
// one result per check. Phase 0 checks the envelope and `hello`; Phase 1 adds editing, undo,
// viewport, import and export checks (CR-05), run against the TypeScript core and later the
// Rust WASM core, which may replace it only when both pass.
import { PROTOCOL_VERSION, isEvent, type ResponseMessage } from "../src/envelope";
import type { RequestResult } from "../src/requests";
import type { Transport } from "./transport";

export type CheckResult = { name: string; passed: boolean; problem?: string };

type Check = {
  name: string;
  run: (transport: Transport, timeoutMilliseconds: number) => Promise<void>;
};

export type ConformanceOptions = { timeoutMilliseconds: number };

const defaultOptions: ConformanceOptions = { timeoutMilliseconds: 2000 };

/** Sends one raw request and waits for the response with the same id. */
export function exchange(
  transport: Transport,
  message: { v: number; id: number; type: string; payload: unknown },
  timeoutMilliseconds = defaultOptions.timeoutMilliseconds,
): Promise<ResponseMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(
        new Error(
          `no response to request ${message.id} (${message.type}) within ${timeoutMilliseconds} ms`,
        ),
      );
    }, timeoutMilliseconds);
    const stop = transport.onMessage((reply) => {
      if (!isEvent(reply) && reply.id === message.id) {
        clearTimeout(timer);
        stop();
        resolve(reply);
      }
    });
    transport.send(message);
  });
}

function expect(condition: boolean, problem: string): void {
  if (!condition) {
    throw new Error(problem);
  }
}

const checks: Check[] = [
  {
    name: "hello answers with the protocol version, the core kind and its capabilities",
    async run(transport, timeoutMilliseconds) {
      const reply = await exchange(
        transport,
        {
          v: PROTOCOL_VERSION,
          id: 1,
          type: "hello",
          payload: { client_version: "conformance" },
        },
        timeoutMilliseconds,
      );
      expect(reply.ok, `hello failed: ${JSON.stringify(reply)}`);
      if (!reply.ok) {
        return;
      }
      const result = reply.result as RequestResult<"hello">;
      expect(
        result.protocol_version === PROTOCOL_VERSION,
        `protocol_version is ${result.protocol_version}`,
      );
      expect(["ts", "rust", "stub"].includes(result.core), `core is ${result.core}`);
      expect(
        typeof result.core_version === "string" && result.core_version.length > 0,
        "core_version is empty",
      );
      expect(Array.isArray(result.capabilities), "capabilities is not a list");
    },
  },
  {
    name: "responses carry the protocol version, the request id and a revision",
    async run(transport, timeoutMilliseconds) {
      const reply = await exchange(
        transport,
        {
          v: PROTOCOL_VERSION,
          id: 4242,
          type: "hello",
          payload: { client_version: "conformance" },
        },
        timeoutMilliseconds,
      );
      expect(reply.v === PROTOCOL_VERSION, `v is ${reply.v}`);
      expect(reply.id === 4242, `id is ${reply.id}`);
      expect(
        !reply.ok || typeof reply.revision === "number",
        "a successful response has no revision",
      );
    },
  },
  {
    name: "concurrent requests are answered with their own ids",
    async run(transport, timeoutMilliseconds) {
      const ids = [11, 12, 13];
      const replies = await Promise.all(
        ids.map((id) =>
          exchange(
            transport,
            { v: PROTOCOL_VERSION, id, type: "hello", payload: { client_version: "conformance" } },
            timeoutMilliseconds,
          ),
        ),
      );
      expect(
        replies.every((reply, index) => reply.id === ids[index]),
        `ids came back as ${replies.map((reply) => reply.id).join(", ")}`,
      );
    },
  },
  {
    name: "an unknown request type is refused with invalid_request",
    async run(transport, timeoutMilliseconds) {
      const reply = await exchange(
        transport,
        { v: PROTOCOL_VERSION, id: 21, type: "no.such.request", payload: {} },
        timeoutMilliseconds,
      );
      expect(!reply.ok && reply.error.code === "invalid_request", `got ${JSON.stringify(reply)}`);
    },
  },
  {
    name: "another protocol version is refused with invalid_request",
    async run(transport, timeoutMilliseconds) {
      const reply = await exchange(
        transport,
        {
          v: PROTOCOL_VERSION + 1,
          id: 22,
          type: "hello",
          payload: { client_version: "conformance" },
        },
        timeoutMilliseconds,
      );
      expect(!reply.ok && reply.error.code === "invalid_request", `got ${JSON.stringify(reply)}`);
    },
  },
];

/** Runs every check against a fresh transport each and reports the results. */
export async function runConformance(
  makeTransport: () => Transport,
  options: ConformanceOptions = defaultOptions,
): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  for (const check of checks) {
    const transport = makeTransport();
    try {
      await check.run(transport, options.timeoutMilliseconds);
      results.push({ name: check.name, passed: true });
    } catch (error) {
      results.push({ name: check.name, passed: false, problem: (error as Error).message });
    } finally {
      transport.close();
    }
  }
  return results;
}
