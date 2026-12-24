// The requests of the server mode adapters (ServerStorage, ServerVersions): one same-origin call to
// `/api/diagrams` that answers with JSON or fails with a StorageError.
import { messages } from "#lib/i18n/en.ts";

import { StorageError } from "./storage-adapter.ts";

/** The messages the adapters write themselves, for failures without an API answer. */
export type ServerStorageMessages = {
  unreachable: string;
  unexpectedAnswer: string;
};

export type ServerRequestOptions = {
  /** Replaced in tests; the browser's `fetch` otherwise. */
  fetchFunction?: typeof fetch;
  messages?: ServerStorageMessages;
};

export const diagramsPath = "/api/diagrams";

export class ServerRequests {
  readonly #fetchFunction: typeof fetch;
  readonly #messages: ServerStorageMessages;

  constructor(options: ServerRequestOptions = {}) {
    // Called through a function, since `fetch` taken off `globalThis` throws "Illegal invocation".
    this.#fetchFunction = options.fetchFunction ?? ((input, init) => globalThis.fetch(input, init));
    this.#messages = options.messages ?? messages.serverStorage;
  }

  /**
   * Sends one same-origin request and returns its JSON body (undefined for 204). No answer is the
   * `offline` problem; 404 `not_found`; 409 `revision_conflict` is `conflict` with the server's
   * revision; 409 `diagram_exists` is `exists` (DM-07.4); any other failure is `failed` with the
   * server's message. A body is JSON unless `contentType` says otherwise; a failure with the
   * `harmlessErrorCode` resolves to undefined.
   */
  async send<Answer>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    body?: ArrayBuffer | Blob,
    options: { contentType?: string; harmlessErrorCode?: string } = {},
  ): Promise<Answer> {
    let response: Response;
    try {
      response = await this.#fetchFunction(path, {
        method,
        credentials: "same-origin",
        headers:
          body === undefined
            ? { Accept: "application/json" }
            : {
                Accept: "application/json",
                "Content-Type": options.contentType ?? "application/json",
              },
        body,
      });
    } catch (error) {
      throw new StorageError("offline", this.#messages.unreachable, { cause: error });
    }
    if (response.status === 204) {
      return undefined as Answer;
    }
    const answerBody = await readJson(response);
    if (response.ok) {
      if (answerBody === undefined) {
        throw this.unexpectedAnswer();
      }
      return answerBody as Answer;
    }
    if (
      options.harmlessErrorCode !== undefined &&
      errorCodeOf(answerBody) === options.harmlessErrorCode
    ) {
      return undefined as Answer;
    }
    throw this.#errorOf(response, answerBody);
  }

  #errorOf(response: Response, answerBody: unknown): StorageError {
    const error = (answerBody as { error?: unknown } | undefined)?.error;
    if (typeof error !== "object" || error === null) {
      return this.unexpectedAnswer();
    }
    const { code, message, revision } = error as {
      code?: unknown;
      message?: unknown;
      revision?: unknown;
    };
    if (typeof code !== "string" || typeof message !== "string") {
      return this.unexpectedAnswer();
    }
    if (response.status === 404) {
      return new StorageError("not_found", message);
    }
    if (code === "revision_conflict") {
      const storedRevision = typeof revision === "number" ? revision : null;
      return new StorageError("conflict", message, { storedRevision });
    }
    if (code === "diagram_exists") {
      return new StorageError("exists", message);
    }
    return new StorageError("failed", message, { serverCode: code });
  }

  /** The error for an answer that is not what the API promises. */
  unexpectedAnswer(): StorageError {
    return new StorageError("failed", this.#messages.unexpectedAnswer);
  }
}

export function diagramPath(diagramId: string): string {
  return `${diagramsPath}/${encodeURIComponent(diagramId)}`;
}

/** The `code` of an API error answer, or null when the body is not one. */
function errorCodeOf(answerBody: unknown): string | null {
  const error = (answerBody as { error?: unknown } | undefined)?.error;
  if (typeof error !== "object" || error === null) {
    return null;
  }
  const { code } = error as { code?: unknown };
  return typeof code === "string" ? code : null;
}

/** The answer's JSON body, or undefined when it has none or it is not JSON. */
async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}
