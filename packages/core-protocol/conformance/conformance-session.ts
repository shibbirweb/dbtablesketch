// A check's view of a core: raw requests over a Transport, with every event and response kept in
// arrival order, so checks can prove what the core announced and when.
import {
  PROTOCOL_VERSION,
  isEvent,
  type CoreMessage,
  type ErrorCode,
  type EventMessage,
  type EventPayload,
  type EventType,
  type ProtocolError,
  type RequestPayload,
  type RequestResult,
  type RequestType,
  type ResponseMessage,
} from "../src/index";
import type { Diagram } from "../src/index";
import { decodeDocument } from "./documents";
import type { Transport } from "./transport";

export class ConformanceProblem extends Error {}

export function expect(condition: boolean, problem: string): asserts condition {
  if (!condition) {
    throw new ConformanceProblem(problem);
  }
}

/** Sends one raw request and waits for the response with the same id. */
export function exchange(
  transport: Transport,
  message: { v: number; id: number; type: string; payload: unknown },
  timeoutMilliseconds: number,
): Promise<ResponseMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(
        new ConformanceProblem(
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

export class ConformanceSession {
  /** Every message from the core since the last `clearMessages`, in arrival order. */
  readonly messages: CoreMessage[] = [];
  private nextRequestId = 1000;

  constructor(
    readonly transport: Transport,
    readonly timeoutMilliseconds: number,
  ) {
    transport.onMessage((message) => this.messages.push(message));
  }

  exchange(message: { v: number; id: number; type: string; payload: unknown }) {
    return exchange(this.transport, message, this.timeoutMilliseconds);
  }

  send<Type extends RequestType>(type: Type, payload: RequestPayload<Type>) {
    return this.exchange({ v: PROTOCOL_VERSION, id: this.nextRequestId++, type, payload });
  }

  /** Sends a request that must succeed and returns its result. */
  async call<Type extends RequestType>(
    type: Type,
    payload: RequestPayload<Type>,
  ): Promise<RequestResult<Type>> {
    const reply = await this.send(type, payload);
    expect(reply.ok, `${type} failed: ${JSON.stringify(reply)}`);
    return reply.result as RequestResult<Type>;
  }

  /** Sends a request that must fail with `code` and returns the error. */
  async refuse<Type extends RequestType>(
    type: Type,
    payload: RequestPayload<Type>,
    code: ErrorCode,
  ): Promise<ProtocolError> {
    const reply = await this.send(type, payload);
    expect(
      !reply.ok && reply.error.code === code,
      `${type} should fail with ${code}, got ${JSON.stringify(reply)}`,
    );
    return (reply as Extract<ResponseMessage, { ok: false }>).error;
  }

  events<Type extends EventType>(event: Type): EventPayload<Type>[] {
    return this.messages
      .filter((message): message is EventMessage => isEvent(message) && message.event === event)
      .map((message) => message.payload as EventPayload<Type>);
  }

  clearMessages(): void {
    this.messages.length = 0;
  }

  /** The open diagram, read back through `serialize`. */
  async document(): Promise<Diagram> {
    const { bytes } = await this.call("serialize", { format: "dbtablesketch" });
    return decodeDocument(bytes);
  }
}
