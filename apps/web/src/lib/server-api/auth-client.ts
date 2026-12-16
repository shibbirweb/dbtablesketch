// The server's setup, sign-in and sign-up endpoints (SV-03, SV-04, AC-01) for the server build's
// /setup, /login and /sign-up pages. Same-origin requests with JSON bodies; the session cookie is the server's
// (HttpOnly), so this client never sees a token. Every failure is an `AuthRequestError`
// (server-api-request.ts).
import {
  AuthRequestError,
  ServerApiRequester,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

export {
  AuthRequestError,
  retryAfterSecondsOf,
  unexpectedAnswerCode,
  unreachableCode,
  type AuthClientMessages,
  type FieldError,
} from "#lib/server-api/server-api-request.ts";

/** A user as the API shows it (`UserResponse`): never a password or its hash. */
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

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

/**
 * What `GET /api/instance/public` tells the signed-out pages (SV-05.7): whether sign-up is open,
 * and the source of the running server (SV-09.3), null when the answer has no web address.
 */
export type PublicInstance = { isSignUpOpen: boolean; sourceUrl: string | null };

/** Only an `http` or `https` address may become a link's `href`. */
const webAddress = /^https?:\/\//;

/** The endpoints the setup, login and sign-up pages call, on a `fetch` that tests can replace. */
export class AuthClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/setup`: 200 with `token_required` before setup, 409 `already_set_up` after. */
  async setupStatus(): Promise<SetupStatus> {
    try {
      const body = await this.#requester.send<{ token_required?: unknown }>("GET", "/api/setup");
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
    const answer = await this.#requester.send<{ user: AuthUser }>("POST", "/api/setup", body);
    return answer.user;
  }

  /** `POST /api/auth/sign-in`: signs the user in (the server sets the cookie). */
  async signIn(details: SignInDetails): Promise<AuthUser> {
    const answer = await this.#requester.send<{ user: AuthUser }>("POST", "/api/auth/sign-in", {
      email: details.email,
      password: details.password,
    });
    return answer.user;
  }

  /** `POST /api/auth/sign-up`: creates a member and signs them in (the server sets the cookie). */
  async signUp(details: SignUpDetails): Promise<AuthUser> {
    const answer = await this.#requester.send<{ user: AuthUser }>("POST", "/api/auth/sign-up", {
      name: details.name,
      email: details.email,
      password: details.password,
    });
    return answer.user;
  }

  /** `GET /api/auth/session`: the signed-in user, or null when the server answers 401. */
  async currentUser(): Promise<AuthUser | null> {
    try {
      const answer = await this.#requester.send<{ user: AuthUser }>("GET", "/api/auth/session");
      return answer.user;
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        return null;
      }
      throw error;
    }
  }

  /**
   * `GET /api/instance/public`: whether sign-up is open (anything but `true` reads as closed) and
   * the source link (anything but an `http` or `https` address reads as none).
   */
  async publicInstance(): Promise<PublicInstance> {
    const answer = await this.#requester.send<{ sign_up_open?: unknown; source_url?: unknown }>(
      "GET",
      "/api/instance/public",
    );
    const sourceUrl = answer.source_url;
    return {
      isSignUpOpen: answer.sign_up_open === true,
      sourceUrl: typeof sourceUrl === "string" && webAddress.test(sourceUrl) ? sourceUrl : null,
    };
  }
}
