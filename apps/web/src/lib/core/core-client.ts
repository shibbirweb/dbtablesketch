// CoreClient (09-core-interface.md, Pieces): the UI's only way to the core. One typed `request`
// per protocol request returns a promise of its result; events reach listeners registered with
// `on`. The UI never touches the document itself (CR-02.3).
import {
  PROTOCOL_VERSION,
  isEvent,
  type CoreMessage,
  type ErrorCode,
  type EventPayload,
  type EventType,
  type RequestPayload,
  type RequestResult,
  type RequestType,
} from "@dbtablesketch/core-protocol";
import type { Transport } from "@dbtablesketch/core-protocol/conformance";

import { measured } from "#lib/state/measured.ts";

/** A request the core refused, with the protocol error code (`not_found`, `unsupported`, ...). */
export class CoreRequestError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly requestType: RequestType,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "CoreRequestError";
  }
}

type PendingRequest = {
  type: RequestType;
  resolve: (result: unknown) => void;
  reject: (error: CoreRequestError) => void;
};

type EventListener<Type extends EventType> = (
  payload: EventPayload<Type>,
  revision: number,
) => void;

export class CoreClient {
  private nextRequestId = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private readonly listeners = new Map<EventType, Set<EventListener<EventType>>>();
  private readonly stopListening: () => void;
  private closed = false;

  constructor(private readonly transport: Transport) {
    this.stopListening = transport.onMessage((message) => this.receive(message));
  }

  /**
   * Sends one request and resolves with its result, or rejects with a CoreRequestError.
   * ArrayBuffers in the payload are moved to the core, so they are empty afterwards.
   */
  request<Type extends RequestType>(
    type: Type,
    payload: RequestPayload<Type>,
  ): Promise<RequestResult<Type>> {
    if (this.closed) {
      return Promise.reject(
        new CoreRequestError("cancelled", "The core connection is closed", type),
      );
    }
    const id = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { type, resolve: resolve as (result: unknown) => void, reject });
      this.transport.send({ v: PROTOCOL_VERSION, id, type, payload });
    });
  }

  /** Listens for one event; returns the function that stops listening. */
  on<Type extends EventType>(event: Type, listener: EventListener<Type>): () => void {
    let listeners = this.listeners.get(event);
    if (!listeners) {
      listeners = new Set();
      this.listeners.set(event, listeners);
    }
    const stored = listener as EventListener<EventType>;
    listeners.add(stored);
    return () => listeners.delete(stored);
  }

  /** Fails every request still waiting, for example when the worker stopped. */
  failPending(code: ErrorCode, message: string): void {
    for (const [id, request] of this.pending) {
      this.pending.delete(id);
      request.reject(new CoreRequestError(code, message, request.type));
    }
  }

  /** Stops the core and fails the requests still waiting with `cancelled`. */
  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.failPending("cancelled", "The core connection was closed");
    this.stopListening();
    this.listeners.clear();
    this.transport.close();
  }

  private receive(message: CoreMessage): void {
    if (isEvent(message)) {
      for (const listener of this.listeners.get(message.event as EventType) ?? []) {
        listener(message.payload as EventPayload<EventType>, message.revision);
      }
      return;
    }
    const request = this.pending.get(message.id);
    if (!request) {
      return;
    }
    this.pending.delete(message.id);
    measured(`answer to ${request.type}`, () => {});
    if (message.ok) {
      request.resolve(message.result);
    } else {
      request.reject(
        new CoreRequestError(
          message.error.code,
          message.error.message,
          request.type,
          message.error.details,
        ),
      );
    }
  }
}
