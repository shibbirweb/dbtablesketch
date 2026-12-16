// The server's setup, sign-in and sign-up endpoints (SV-03, SV-04, AC-01) for the server build's
// /setup, /login and /sign-up pages. Same-origin requests with JSON bodies; the session cookie is the server's
// (HttpOnly), so this client never sees a token. Every failure is an `AuthRequestError` with the
// server's stable code and message (crates/dbtablesketch-server/src/error.rs), its field errors
// for `invalid_fields` and the wait from `Retry-After` for `too_many_sign_ins`.

/** A user as the API shows it (`UserResponse`): never a password or its hash. */
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

/** One field's error in an `invalid_fields` answer (decision D6 of the server-accounts plan). */
export type FieldError = { code: string; message: string };

/** What `GET /api/setup` says: setup is still open (and whether it needs the token), or done. */
export type SetupStatus = { isSetUp: false; isTokenRequired: boolean } | { isSetUp: true };

/** The setup form's values. `setupToken` is sent only when the server asks for one (SV-03.6). */
export type SetupDetails = {
  name: string;
  email: string;
  password: string;
  setupToken?: string;
};

/** The sign-in form's values. */
export type SignInDetails = { email: string; password: string };

/** The sign-up form's values (AC-01.1). */
export type SignUpDetails = { name: string; email: string; password: string };

/** What `GET /api/instance/public` tells the signed-out pages (SV-05.7). */
export type PublicInstance = { isSignUpOpen: boolean };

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

/** The messages this client writes itself, for failures without an API answer. */
export type AuthClientMessages = {
  unreachable: string;
  unexpectedAnswer: string;
};

/** The endpoints the setup, login and sign-up pages call, on a `fetch` that tests can replace. */
export class AuthClient {
  readonly #fetchFunction: typeof fetch;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    // Called through a function, since `fetch` taken off `globalThis` throws "Illegal invocation".
    this.#fetchFunction = fetchFunction ?? ((input, init) => globalThis.fetch(input, init));
  }

  /** `GET /api/setup`: 200 with `token_required` before setup, 409 `already_set_up` after. */
  async setupStatus(): Promise<SetupStatus> {
    try {
      const body = await this.#request<{ token_required?: unknown }>("GET", "/api/setup");
      return { isSetUp: false, isTokenRequired: body.token_required === true };
    } catch (error) {
      if (error instanceof AuthRequestError && error.code === "already_set_up") {
        return { isSetUp: true };
      }
      throw error;
    }
  }

  /** `POST /api/setup`: creates the instance admin and signs them in (the server sets the cookie). */
  async setUp(details: SetupDetails): Promise<AuthUser> {
    const body: Record<string, string> = {
      name: details.name,
      email: details.email,
      password: details.password,
    };
    if (details.setupToken !== undefined) {
      body.setup_token = details.setupToken;
    }
    const answer = await this.#request<{ user: AuthUser }>("POST", "/api/setup", body);
    return answer.user;
  }

  /** `POST /api/auth/sign-in`: signs the user in (the server sets the cookie). */
  async signIn(details: SignInDetails): Promise<AuthUser> {
    const answer = await this.#request<{ user: AuthUser }>("POST", "/api/auth/sign-in", {
      email: details.email,
      password: details.password,
    });
    return answer.user;
  }

  /** `POST /api/auth/sign-up`: creates a member and signs them in (the server sets the cookie). */
  async signUp(details: SignUpDetails): Promise<AuthUser> {
    const answer = await this.#request<{ user: AuthUser }>("POST", "/api/auth/sign-up", {
      name: details.name,
      email: details.email,
      password: details.password,
    });
    return answer.user;
  }

  /** `GET /api/auth/session`: the signed-in user, or null when the server answers 401. */
  async currentUser(): Promise<AuthUser | null> {
    try {
      const answer = await this.#request<{ user: AuthUser }>("GET", "/api/auth/session");
      return answer.user;
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        return null;
      }
      throw error;
    }
  }

  /** `GET /api/instance/public`: whether sign-up is open; anything but `true` reads as closed. */
  async publicInstance(): Promise<PublicInstance> {
    const answer = await this.#request<{ sign_up_open?: unknown }>("GET", "/api/instance/public");
    return { isSignUpOpen: answer.sign_up_open === true };
  }

  /** Sends one request and returns its JSON body on success; throws `AuthRequestError` otherwise. */
  async #request<Answer>(
    method: "GET" | "POST",
    path: string,
    body?: Record<string, string>,
  ): Promise<Answer> {
    let response: Response;
    try {
      response = await this.#fetchFunction(path, {
        method,
        credentials: "same-origin",
        headers:
          body === undefined
            ? { Accept: "application/json" }
            : { Accept: "application/json", "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new AuthRequestError({
        code: unreachableCode,
        message: this.#messages.unreachable,
        status: 0,
      });
    }
    const answerBody = await readJson(response);
    if (response.ok) {
      if (answerBody === undefined) {
        throw this.#unexpectedAnswer(response.status);
      }
      return answerBody as Answer;
    }
    throw this.#errorOf(response, answerBody);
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
