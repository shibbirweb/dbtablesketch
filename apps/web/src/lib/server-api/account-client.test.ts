// The account client on a fake `fetch` that records each request and answers from a list.
import { describe, expect, test } from "vitest";

import { AccountClient } from "./account-client";
import { AuthRequestError, unexpectedAnswerCode } from "./server-api-request";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

/** Built at run time, so no password is a literal (decision D8 of the server-accounts plan). */
const currentPassword = "correct horse ".repeat(2);
const newPassword = "battery staple ".repeat(2);

const member = { id: "0194", name: "Bea", email: "bea@example.com", role: "member" };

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
  return { requests, client: new AccountClient(clientMessages, fetchFunction) };
}

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function noContentResponse() {
  return new Response(null, { status: 204 });
}

function sentBody(request: RecordedRequest | undefined): unknown {
  return JSON.parse(String(request?.init.body));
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

describe("the account client", () => {
  test("AC-01.5 reading the account answers the signed-in user", async () => {
    const { client, requests } = fakeFetch([jsonResponse(200, { user: member })]);

    expect(await client.readAccount()).toEqual(member);
    expect(requests[0]?.path).toBe("/api/account");
    expect(requests[0]?.init.method).toBe("GET");
  });

  test("AC-01.5 a profile change sends only the given fields under their API keys", async () => {
    const renamed = { ...member, name: "Bea B" };
    const moved = { ...member, email: "bea@example.org" };
    const { client, requests } = fakeFetch([
      jsonResponse(200, { user: renamed }),
      jsonResponse(200, { user: moved }),
    ]);

    expect(await client.updateProfile({ name: "Bea B" })).toEqual(renamed);
    expect(requests[0]?.path).toBe("/api/account");
    expect(requests[0]?.init.method).toBe("PATCH");
    expect(new Headers(requests[0]?.init.headers).get("Content-Type")).toBe("application/json");
    expect(sentBody(requests[0])).toEqual({ name: "Bea B" });

    expect(await client.updateProfile({ email: moved.email, currentPassword })).toEqual(moved);
    expect(sentBody(requests[1])).toEqual({
      email: moved.email,
      current_password: currentPassword,
    });
  });

  test("AC-01.5 a wrong password, a taken email and a refused name come back with their fields", async () => {
    const { client } = fakeFetch([
      jsonResponse(422, {
        error: {
          code: "wrong_password",
          message: "Your current password is missing or wrong.",
          fields: {
            current_password: {
              code: "wrong_password",
              message: "Your current password is missing or wrong.",
            },
          },
        },
      }),
      jsonResponse(409, {
        error: { code: "email_taken", message: "An account with this email already exists." },
      }),
      jsonResponse(422, {
        error: {
          code: "invalid_fields",
          message: "Some fields are not valid.",
          fields: { name: { code: "name_required", message: "Enter a name." } },
        },
      }),
    ]);

    const wrongPassword = await caughtError(
      client.updateProfile({ email: "bea@example.org", currentPassword: "" }),
    );
    expect(wrongPassword.code).toBe("wrong_password");
    expect(wrongPassword.status).toBe(422);
    expect(wrongPassword.fields.current_password?.code).toBe("wrong_password");

    const taken = await caughtError(client.updateProfile({ email: "ada@example.com" }));
    expect(taken.code).toBe("email_taken");
    expect(taken.status).toBe(409);

    const refusedName = await caughtError(client.updateProfile({ name: " " }));
    expect(refusedName.code).toBe("invalid_fields");
    expect(refusedName.fields).toEqual({
      name: { code: "name_required", message: "Enter a name." },
    });
  });

  test("AC-01.6 changing the password posts both passwords and takes the 204", async () => {
    const { client, requests } = fakeFetch([noContentResponse()]);

    await client.changePassword({ currentPassword, newPassword });
    expect(requests[0]?.path).toBe("/api/account/password");
    expect(requests[0]?.init.method).toBe("POST");
    expect(sentBody(requests[0])).toEqual({
      current_password: currentPassword,
      new_password: newPassword,
    });
  });

  test("AC-01.7 too many wrong passwords come back with the wait", async () => {
    const { client } = fakeFetch([
      jsonResponse(
        429,
        { error: { code: "too_many_sign_ins", message: "Too many sign-in attempts." } },
        { "Retry-After": "120" },
      ),
    ]);

    const error = await caughtError(client.changePassword({ currentPassword, newPassword }));
    expect(error.code).toBe("too_many_sign_ins");
    expect(error.retryAfterSeconds).toBe(120);
  });

  test("AC-01.8 sign out and sign out everywhere post to their endpoints", async () => {
    const { client, requests } = fakeFetch([noContentResponse(), noContentResponse()]);

    await client.signOut();
    await client.signOutEverywhere();
    expect(requests.map((request) => [request.init.method, request.path])).toEqual([
      ["POST", "/api/auth/sign-out"],
      ["POST", "/api/auth/sign-out-everywhere"],
    ]);
    expect(requests[0]?.init.body).toBeUndefined();
  });

  test("AC-01.8 a sign-out refused without an API answer is unexpected", async () => {
    const { client } = fakeFetch([new Response("Bad gateway", { status: 502 })]);

    const error = await caughtError(client.signOutEverywhere());
    expect(error.code).toBe(unexpectedAnswerCode);
    expect(error.status).toBe(502);
  });

  test("AC-02.2 deleting the account sends the password and confirmation and takes the 204", async () => {
    const { client, requests } = fakeFetch([noContentResponse()]);

    await client.deleteAccount({ password: currentPassword, confirmation: member.email });
    expect(requests[0]?.path).toBe("/api/account");
    expect(requests[0]?.init.method).toBe("DELETE");
    expect(sentBody(requests[0])).toEqual({
      password: currentPassword,
      confirmation: member.email,
    });
  });

  test("AC-02.2 a wrong password comes back with its field", async () => {
    const { client } = fakeFetch([
      jsonResponse(422, {
        error: {
          code: "wrong_password",
          message: "Your current password is missing or wrong.",
          fields: {
            current_password: {
              code: "wrong_password",
              message: "Your current password is missing or wrong.",
            },
          },
        },
      }),
    ]);

    const error = await caughtError(
      client.deleteAccount({ password: newPassword, confirmation: member.email }),
    );
    expect(error.code).toBe("wrong_password");
    expect(error.status).toBe(422);
    expect(error.fields.current_password?.code).toBe("wrong_password");
  });

  test("AC-02.5 the admin's deletion comes back as last_admin", async () => {
    const { client } = fakeFetch([
      jsonResponse(409, {
        error: { code: "last_admin", message: "The instance admin cannot delete their account." },
      }),
    ]);

    const error = await caughtError(
      client.deleteAccount({ password: currentPassword, confirmation: member.email }),
    );
    expect(error.code).toBe("last_admin");
    expect(error.status).toBe(409);
    expect(error.fields).toEqual({});
  });

  test("AC-02.1 counting the diagrams answers the length of the diagram list", async () => {
    const diagram = (id: string) => ({
      id,
      name: `Diagram ${id}`,
      dialect: "postgresql",
      table_count: 0,
      updated_at: "2026-12-17T00:00:00Z",
    });
    const { client, requests } = fakeFetch([
      jsonResponse(200, [diagram("a"), diagram("b"), diagram("c")]),
      jsonResponse(200, { diagrams: [] }),
    ]);

    expect(await client.countDiagrams()).toBe(3);
    expect(requests[0]?.path).toBe("/api/diagrams");
    expect(requests[0]?.init.method).toBe("GET");

    const error = await caughtError(client.countDiagrams());
    expect(error.code).toBe(unexpectedAnswerCode);
  });
});
