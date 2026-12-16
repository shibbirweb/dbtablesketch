// The auth client on a fake `fetch` that records each request and answers from a list.
import { describe, expect, test } from "vitest";

import {
  AuthClient,
  AuthRequestError,
  retryAfterSecondsOf,
  unexpectedAnswerCode,
  unreachableCode,
} from "./auth-client";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

/** Built at run time, so no password is a literal (decision D8 of the server-accounts plan). */
const examplePassword = "correct horse ".repeat(2);

const admin = { id: "0193", name: "Ada", email: "ada@example.com", role: "admin" };

type RecordedRequest = { path: string; init: RequestInit };

/** A fetch that answers each call with the next response and records what it was asked. */
function fakeFetch(responses: Array<Response | Error>) {
  const requests: RecordedRequest[] = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(input), init: init ?? {} });
    const next = responses.shift();
    if (next === undefined || next instanceof Error) {
      throw next ?? new Error("no answer left");
    }
    return next;
  }) as typeof fetch;
  return { requests, client: new AuthClient(clientMessages, fetchFunction) };
}

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function errorResponse(status: number, code: string, message: string, extra = {}) {
  return jsonResponse(status, { error: { code, message, ...extra } });
}

async function caughtError(promise: Promise<unknown>): Promise<AuthRequestError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AuthRequestError) {
      return error;
    }
    throw error;
  }
  throw new Error("the request did not fail");
}

describe("the auth client", () => {
  test("SV-03.6 the setup status says whether setup asks for the token", async () => {
    const { client, requests } = fakeFetch([
      jsonResponse(200, { token_required: true }),
      jsonResponse(200, { token_required: false }),
    ]);
    expect(await client.setupStatus()).toEqual({ isSetUp: false, isTokenRequired: true });
    expect(await client.setupStatus()).toEqual({ isSetUp: false, isTokenRequired: false });
    expect(requests[0]?.path).toBe("/api/setup");
    expect(requests[0]?.init.method).toBe("GET");
    expect(requests[0]?.init.credentials).toBe("same-origin");
  });

  test("SV-03.4 the setup status after setup is set up, not a failure", async () => {
    const { client } = fakeFetch([errorResponse(409, "already_set_up", "Already set up.")]);
    expect(await client.setupStatus()).toEqual({ isSetUp: true });
  });

  test("SV-03.2 setup posts the form as JSON and answers the admin", async () => {
    const { client, requests } = fakeFetch([jsonResponse(201, { user: admin })]);
    const user = await client.setUp({
      name: "Ada",
      email: "ada@example.com",
      password: examplePassword,
    });
    expect(user).toEqual(admin);
    expect(requests[0]?.path).toBe("/api/setup");
    expect(requests[0]?.init.method).toBe("POST");
    expect(new Headers(requests[0]?.init.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({
      name: "Ada",
      email: "ada@example.com",
      password: examplePassword,
    });
  });

  test("SV-03.6 setup sends the setup token only when given", async () => {
    const setupToken = "token-".repeat(3);
    const { client, requests } = fakeFetch([jsonResponse(201, { user: admin })]);
    await client.setUp({ name: "Ada", email: "a@b.c", password: examplePassword, setupToken });
    expect(JSON.parse(String(requests[0]?.init.body)).setup_token).toBe(setupToken);
  });

  test("SV-03.6 a wrong setup token is setup_token_invalid with the server's message", async () => {
    const { client } = fakeFetch([
      errorResponse(403, "setup_token_invalid", "The setup token is missing or wrong."),
    ]);
    const error = await caughtError(
      client.setUp({ name: "Ada", email: "a@b.c", password: examplePassword }),
    );
    expect(error.code).toBe("setup_token_invalid");
    expect(error.status).toBe(403);
    expect(error.message).toBe("The setup token is missing or wrong.");
  });

  test("field errors come back per field", async () => {
    const { client } = fakeFetch([
      errorResponse(422, "invalid_fields", "Some fields need changes.", {
        fields: {
          name: { code: "name_required", message: "Enter a name." },
          password: { code: "password_length", message: "Use 12 to 128 characters." },
          broken: { code: 3 },
        },
      }),
    ]);
    const error = await caughtError(client.setUp({ name: "", email: "a@b.c", password: "short" }));
    expect(error.code).toBe("invalid_fields");
    expect(error.fields).toEqual({
      name: { code: "name_required", message: "Enter a name." },
      password: { code: "password_length", message: "Use 12 to 128 characters." },
    });
  });

  test("sign-in posts the email and password and answers the user", async () => {
    const { client, requests } = fakeFetch([jsonResponse(200, { user: admin })]);
    expect(await client.signIn({ email: "ada@example.com", password: examplePassword })).toEqual(
      admin,
    );
    expect(requests[0]?.path).toBe("/api/auth/sign-in");
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({
      email: "ada@example.com",
      password: examplePassword,
    });
  });

  test("a wrong password is invalid_credentials with the server's message", async () => {
    const { client } = fakeFetch([
      errorResponse(401, "invalid_credentials", "Email or password is incorrect."),
    ]);
    const error = await caughtError(client.signIn({ email: "a@b.c", password: examplePassword }));
    expect(error.code).toBe("invalid_credentials");
    expect(error.message).toBe("Email or password is incorrect.");
    expect(error.retryAfterSeconds).toBeNull();
  });

  test("too many sign-ins carries the wait from Retry-After", async () => {
    const { client } = fakeFetch([
      jsonResponse(
        429,
        { error: { code: "too_many_sign_ins", message: "Too many failed sign-ins." } },
        { "Retry-After": "840" },
      ),
    ]);
    const error = await caughtError(client.signIn({ email: "a@b.c", password: examplePassword }));
    expect(error.code).toBe("too_many_sign_ins");
    expect(error.retryAfterSeconds).toBe(840);
  });

  test("a failed connection and an answer that is not the API's are their own codes", async () => {
    const { client } = fakeFetch([
      new TypeError("Failed to fetch"),
      new Response("<html>Bad gateway</html>", { status: 502 }),
      new Response("not json", { status: 200 }),
    ]);
    const unreachable = await caughtError(client.signIn({ email: "a", password: "b" }));
    expect(unreachable.code).toBe(unreachableCode);
    expect(unreachable.message).toBe("No connection.");
    const badGateway = await caughtError(client.signIn({ email: "a", password: "b" }));
    expect(badGateway.code).toBe(unexpectedAnswerCode);
    expect(badGateway.status).toBe(502);
    expect(badGateway.message).toBe("Odd answer.");
    const notJson = await caughtError(client.setupStatus());
    expect(notJson.code).toBe(unexpectedAnswerCode);
  });

  test("AC-01.1 sign-up posts the name, email and password and answers the member", async () => {
    const member = { id: "0194", name: "Bea", email: "bea@example.com", role: "member" };
    const { client, requests } = fakeFetch([jsonResponse(201, { user: member })]);
    expect(
      await client.signUp({ name: "Bea", email: "bea@example.com", password: examplePassword }),
    ).toEqual(member);
    expect(requests[0]?.path).toBe("/api/auth/sign-up");
    expect(requests[0]?.init.method).toBe("POST");
    expect(requests[0]?.init.credentials).toBe("same-origin");
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({
      name: "Bea",
      email: "bea@example.com",
      password: examplePassword,
    });
  });

  test("SV-05.6 sign-up while closed is sign_up_closed with the server's message", async () => {
    const closedMessage = "Sign-up is closed on this instance. Ask its admin for an account.";
    const { client } = fakeFetch([errorResponse(403, "sign_up_closed", closedMessage)]);
    const error = await caughtError(
      client.signUp({ name: "Bea", email: "a@b.c", password: examplePassword }),
    );
    expect(error.code).toBe("sign_up_closed");
    expect(error.status).toBe(403);
    expect(error.message).toBe(closedMessage);
  });

  test("AC-01.3 sign-up with a taken email is email_taken", async () => {
    const { client } = fakeFetch([
      errorResponse(409, "email_taken", "An account with this email already exists."),
    ]);
    const error = await caughtError(
      client.signUp({ name: "Bea", email: "ada@example.com", password: examplePassword }),
    );
    expect(error.code).toBe("email_taken");
    expect(error.status).toBe(409);
    expect(error.message).toBe("An account with this email already exists.");
  });

  test("AC-01.2 sign-up's field errors come back per field", async () => {
    const { client } = fakeFetch([
      errorResponse(422, "invalid_fields", "Some fields need changes.", {
        fields: {
          name: { code: "name_required", message: "Enter a name." },
          email: { code: "email_invalid", message: "Enter a valid email." },
        },
      }),
    ]);
    const error = await caughtError(
      client.signUp({ name: "", email: "nope", password: examplePassword }),
    );
    expect(error.code).toBe("invalid_fields");
    expect(Object.keys(error.fields)).toEqual(["name", "email"]);
  });

  test("AC-01.3 too many sign-ups carries the wait from Retry-After", async () => {
    const { client } = fakeFetch([
      jsonResponse(
        429,
        { error: { code: "too_many_sign_ins", message: "Too many failed sign-ins." } },
        { "Retry-After": "60" },
      ),
    ]);
    const error = await caughtError(
      client.signUp({ name: "Bea", email: "a@b.c", password: examplePassword }),
    );
    expect(error.code).toBe("too_many_sign_ins");
    expect(error.retryAfterSeconds).toBe(60);
  });

  test("AC-01.4 the current user is the session's user, or null when signed out", async () => {
    const { client, requests } = fakeFetch([
      jsonResponse(200, { user: admin }),
      errorResponse(401, "unauthenticated", "Sign in first."),
    ]);
    expect(await client.currentUser()).toEqual(admin);
    expect(await client.currentUser()).toBeNull();
    expect(requests[0]?.path).toBe("/api/auth/session");
    expect(requests[0]?.init.method).toBe("GET");
  });

  test("AC-01.4 the current user passes on failures other than 401", async () => {
    const { client } = fakeFetch([new TypeError("Failed to fetch")]);
    const error = await caughtError(client.currentUser());
    expect(error.code).toBe(unreachableCode);
  });

  test("SV-05.7 the public instance says whether sign-up is open", async () => {
    const { client, requests } = fakeFetch([
      jsonResponse(200, { sign_up_open: true }),
      jsonResponse(200, { sign_up_open: false }),
      jsonResponse(200, { sign_up_open: "yes" }),
    ]);
    expect(await client.publicInstance()).toMatchObject({ isSignUpOpen: true });
    expect(await client.publicInstance()).toMatchObject({ isSignUpOpen: false });
    expect(await client.publicInstance()).toMatchObject({ isSignUpOpen: false });
    expect(requests[0]?.path).toBe("/api/instance/public");
    expect(requests[0]?.init.method).toBe("GET");
  });

  test("SV-09.3 the public instance gives the server's source link", async () => {
    const { client } = fakeFetch([
      jsonResponse(200, { sign_up_open: false, source_url: "https://git.example.com/fork" }),
      jsonResponse(200, { sign_up_open: false, source_url: "http://git.example.com/fork" }),
    ]);
    expect(await client.publicInstance()).toEqual({
      isSignUpOpen: false,
      sourceUrl: "https://git.example.com/fork",
    });
    expect((await client.publicInstance()).sourceUrl).toBe("http://git.example.com/fork");
  });

  test("SV-09.3 a source link that is not a web address reads as none", async () => {
    const { client } = fakeFetch([
      jsonResponse(200, { sign_up_open: true }),
      jsonResponse(200, { sign_up_open: true, source_url: 42 }),
      jsonResponse(200, { sign_up_open: true, source_url: "javascript:alert(1)" }),
      jsonResponse(200, { sign_up_open: true, source_url: "git.example.com/fork" }),
    ]);
    for (let answerNumber = 0; answerNumber < 4; answerNumber += 1) {
      expect(await client.publicInstance()).toEqual({ isSignUpOpen: true, sourceUrl: null });
    }
  });

  test("Retry-After reads whole seconds only", () => {
    expect(retryAfterSecondsOf("30")).toBe(30);
    expect(retryAfterSecondsOf(" 5 ")).toBe(5);
    expect(retryAfterSecondsOf(null)).toBeNull();
    expect(retryAfterSecondsOf("Wed, 21 Oct 2026 07:28:00 GMT")).toBeNull();
  });
});
