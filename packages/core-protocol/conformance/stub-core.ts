// The smallest core that speaks the protocol: it answers `hello` and refuses everything else
// properly. The harness is tested against it in Phase 0 (CR-01.2).
import { PROTOCOL_VERSION, type CoreMessage, type RequestMessage } from "../src/envelope";
import { requestTypes } from "../src/requests";

export const stubCoreVersion = "0.0.0";

export function stubCore(message: RequestMessage, post: (message: CoreMessage) => void): void {
  const fail = (code: "invalid_request" | "unsupported", text: string) =>
    post({ v: PROTOCOL_VERSION, id: message.id, ok: false, error: { code, message: text } });
  if (message.v !== PROTOCOL_VERSION) {
    fail(
      "invalid_request",
      `Protocol version ${message.v} is not supported; this core speaks ${PROTOCOL_VERSION}`,
    );
    return;
  }
  if (!(requestTypes as readonly string[]).includes(message.type)) {
    fail("invalid_request", `Unknown request type ${message.type}`);
    return;
  }
  if (message.type === "hello") {
    post({
      v: PROTOCOL_VERSION,
      id: message.id,
      ok: true,
      revision: 0,
      result: {
        core: "stub",
        core_version: stubCoreVersion,
        protocol_version: PROTOCOL_VERSION,
        capabilities: [],
      },
    });
    return;
  }
  fail("unsupported", `The stub core does not support ${message.type}`);
}
