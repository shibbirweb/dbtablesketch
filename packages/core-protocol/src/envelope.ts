// The message envelope (09-core-interface.md, Message envelope).

export const PROTOCOL_VERSION = 1;

export const errorCodes = [
  "invalid_request",
  "invalid_op",
  "not_found",
  "conflict",
  "parse_error",
  "unsupported",
  "too_large",
  "cancelled",
  "no_document",
  "internal",
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export type ProtocolError = { code: ErrorCode; message: string; details?: Record<string, unknown> };

/** UI to core. `id` is chosen by the client and echoed in the response. */
export type RequestMessage<Type extends string = string, Payload = unknown> = {
  v: number;
  id: number;
  type: Type;
  payload: Payload;
};

/** Core to UI, answering request `id`. `revision` is the document revision after the request. */
export type ResponseMessage<Result = unknown> =
  | { v: number; id: number; ok: true; revision: number; result: Result }
  | { v: number; id: number; ok: false; error: ProtocolError };

/** Core to UI, pushed without a request. */
export type EventMessage<Event extends string = string, Payload = unknown> = {
  v: number;
  event: Event;
  revision: number;
  payload: Payload;
};

export type CoreMessage = ResponseMessage | EventMessage;

export function isEvent(message: CoreMessage): message is EventMessage {
  return "event" in message;
}
