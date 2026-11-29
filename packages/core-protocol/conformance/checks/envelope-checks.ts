// The message envelope and `hello` (CR-01.2): every core passes these, the stub core included.
import { PROTOCOL_VERSION, type RequestResult } from "../../src/index";
import { expect } from "../conformance-session";
import type { ConformanceCheck } from "./conformance-check";

const hello = (id: number) => ({
  v: PROTOCOL_VERSION,
  id,
  type: "hello",
  payload: { client_version: "conformance" },
});

export const envelopeChecks: ConformanceCheck[] = [
  {
    name: "hello answers with the protocol version, the core kind and its capabilities",
    requires: [],
    covers: { requests: ["hello"] },
    async run(session) {
      const reply = await session.exchange(hello(1));
      expect(reply.ok, `hello failed: ${JSON.stringify(reply)}`);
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
    requires: [],
    covers: {},
    async run(session) {
      const reply = await session.exchange(hello(4242));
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
    requires: [],
    covers: {},
    async run(session) {
      const ids = [11, 12, 13];
      const replies = await Promise.all(ids.map((id) => session.exchange(hello(id))));
      expect(
        replies.every((reply, position) => reply.id === ids[position]),
        `ids came back as ${replies.map((reply) => reply.id).join(", ")}`,
      );
    },
  },
  {
    name: "an unknown request type is refused with invalid_request",
    requires: [],
    covers: { errors: ["invalid_request"] },
    async run(session) {
      const reply = await session.exchange({
        v: PROTOCOL_VERSION,
        id: 21,
        type: "no.such.request",
        payload: {},
      });
      expect(!reply.ok && reply.error.code === "invalid_request", `got ${JSON.stringify(reply)}`);
    },
  },
  {
    name: "another protocol version is refused with invalid_request",
    requires: [],
    covers: { errors: ["invalid_request"] },
    async run(session) {
      const reply = await session.exchange({ ...hello(22), v: PROTOCOL_VERSION + 1 });
      expect(!reply.ok && reply.error.code === "invalid_request", `got ${JSON.stringify(reply)}`);
    },
  },
];
