// One request to the server's JSON API, shared by the clients of the server build's pages (the
// account pages and the settings pages). Same-origin requests with JSON bodies; the session
// cookie is the server's (HttpOnly), so no client sees a token. Every failure is an
// `AuthRequestError` with the server's stable code and message
// (crates/dbtablesketch-server/src/error.rs), its field errors for `invalid_fields` and the wait
// from `Retry-After` for `too_many_sign_ins`.

/** One field's error in an `invalid_fields` answer (decision D6 of the server-accounts plan). */
export type FieldError = { code: string; message: string };

/** The code of a failure that never reached the server or got no API answer. */
export const unreachableCode = "unreachable";

/** The code of an answer that is not the API's error body, such as a proxy's 502 page. */
export const unexpectedAnswerCode = "unexpected_answer";

/** A failed request: the server's error code and message, or one of the two codes above. */
export class AuthRequestError extends Error {
  /** The stable code, such as `invalid_credentials` or `setup_token_invalid`. */
  readonly code: string;
  /** The HTTP status, or 0 when no answer came. */
  readonly status: number;
  /** Each failing field's error, for `invalid_fields`; empty otherwise. */
  readonly fields: Record<string, FieldError>;
  /** Seconds until sign-in may be tried again, for `too_many_sign_ins`; null otherwise. */
  readonly retryAfterSeconds: number | null;

  constructor(details: {
    code: string;
    message: string;
    status: number;
    fields?: Record<string, FieldError>;
    retryAfterSeconds?: number | null;
  }) {
    super(details.message);
    this.name = "AuthRequestError";
    this.code = details.code;
    this.status = details.status;
    this.fields = details.fields ?? {};
    this.retryAfterSeconds = details.retryAfterSeconds ?? null;
  }
}

/** The messages a client writes itself, for failures without an API answer. */
export type AuthClientMessages = {
  unreachable: string;
  unexpectedAnswer: string;
};

/** The HTTP methods the server's JSON API takes. */
export type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** What a request sends: an object to write as JSON, or the bytes of a JSON text as they are. */
type RequestBody = Record<string, unknown> | ArrayBuffer;

/** Sends requests to the server's JSON API on a `fetch` that tests can replace. */
export class ServerApiRequester {
  readonly #fetchFunction: typeof fetch;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    // Called through a function, since `fetch` taken off `globalThis` throws "Illegal invocation".
    this.#fetchFunction = fetchFunction ?? ((input, init) => globalThis.fetch(input, init));
  }

  /** Sends one request and returns its JSON body on success; throws `AuthRequestError` otherwise. */
  async send<Answer>(method: ApiMethod, path: string, body?: RequestBody): Promise<Answer> {
    const { response, answerBody } = await this.#request(method, path, body);
    if (answerBody === undefined) {
      throw this.#unexpectedAnswer(response.status);
    }
    return answerBody as Answer;
  }

  /**
   * Sends one request whose success has no body, such as a 204 (`POST /api/auth/sign-out`);
   * throws `AuthRequestError` on a failure.
   */
  async sendWithoutAnswer(method: ApiMethod, path: string, body?: RequestBody): Promise<void> {
    await this.#request(method, path, body);
  }

  /** The successful answer and its JSON body (undefined when it has none). */
  async #request(
    method: ApiMethod,
    path: string,
    body: RequestBody | undefined,
  ): Promise<{ response: Response; answerBody: unknown }> {
    let response: Response;
    try {
      response = await this.#fetchFunction(path, {
        method,
        credentials: "same-origin",
        headers:
          body === undefined
            ? { Accept: "application/json" }
            : { Accept: "application/json", "Content-Type": "application/json" },
        body: body === undefined || body instanceof ArrayBuffer ? body : JSON.stringify(body),
      });
    } catch {
      throw new AuthRequestError({
        code: unreachableCode,
        message: this.#messages.unreachable,
        status: 0,
      });
    }
    const answerBody = await readJson(response);
    if (!response.ok) {
      throw this.#errorOf(response, answerBody);
    }
    return { response, answerBody };
  }

  #errorOf(response: Response, answerBody: unknown): AuthRequestError {
    const error = (answerBody as { error?: unknown } | undefined)?.error;
    if (typeof error !== "object" || error === null) {
      return this.#unexpectedAnswer(response.status);
    }
    const { code, message, fields } = error as {
      code?: unknown;
      message?: unknown;
      fields?: unknown;
    };
    if (typeof code !== "string" || typeof message !== "string") {
      return this.#unexpectedAnswer(response.status);
    }
    return new AuthRequestError({
      code,
      message,
      status: response.status,
      fields: fieldErrorsOf(fields),
      retryAfterSeconds: retryAfterSecondsOf(response.headers.get("Retry-After")),
    });
  }

  #unexpectedAnswer(status: number): AuthRequestError {
    return new AuthRequestError({
      code: unexpectedAnswerCode,
      message: this.#messages.unexpectedAnswer,
      status,
    });
  }
}

/** The answer's JSON body, or undefined when it has none or it is not JSON. */
async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

/** The `fields` map of an `invalid_fields` answer, keeping only well-formed entries. */
function fieldErrorsOf(fields: unknown): Record<string, FieldError> {
  if (typeof fields !== "object" || fields === null) {
    return {};
  }
  const fieldErrors: Record<string, FieldError> = {};
  for (const [fieldName, fieldError] of Object.entries(fields)) {
    const { code, message } = (fieldError ?? {}) as { code?: unknown; message?: unknown };
    if (typeof code === "string" && typeof message === "string") {
      fieldErrors[fieldName] = { code, message };
    }
  }
  return fieldErrors;
}

/** `Retry-After` as whole seconds (the server sends seconds, at least 1), or null. */
export function retryAfterSecondsOf(headerValue: string | null): number | null {
  if (headerValue === null || !/^\d+$/.test(headerValue.trim())) {
    return null;
  }
  return Number(headerValue.trim());
}
