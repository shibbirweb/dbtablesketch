// The instance settings client on a fake `fetch` that records each request and answers from a list.
import { describe, expect, test } from "vitest";

import { InstanceSettingsClient } from "./instance-settings-client";
import { AuthRequestError, unreachableCode } from "./server-api-request";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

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
  return { requests, client: new InstanceSettingsClient(clientMessages, fetchFunction) };
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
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

describe("the instance settings client", () => {
  test("SV-05.5 reading the settings answers each one by its page name", async () => {
    const { client, requests } = fakeFetch([
      jsonResponse(200, { sign_up_open: false, playground_open: false, update_check: "off" }),
    ]);

    expect(await client.readSettings()).toEqual({
      isSignUpOpen: false,
      isPlaygroundOpen: false,
      playgroundTableCap: null,
      isSnapshotExpiryOn: false,
      updateCheck: "off",
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.path).toBe("/api/instance/settings");
    expect(requests[0]?.init.method).toBe("GET");
    expect(requests[0]?.init.body).toBeUndefined();
  });

  test("SV-05.1 a missing or unknown value reads as its default", async () => {
    const { client } = fakeFetch([jsonResponse(200, { sign_up_open: "yes", update_check: 3 })]);

    expect(await client.readSettings()).toEqual({
      isSignUpOpen: false,
      isPlaygroundOpen: true,
      playgroundTableCap: null,
      isSnapshotExpiryOn: false,
      updateCheck: "off",
    });
  });

  test("SV-05.1 saving puts only the changed settings under their API keys", async () => {
    const { client, requests } = fakeFetch([
      jsonResponse(200, { sign_up_open: true, update_check: "daily" }),
      jsonResponse(200, { sign_up_open: true, update_check: "manual" }),
      jsonResponse(200, { sign_up_open: true, playground_open: false, update_check: "manual" }),
    ]);

    expect(await client.saveSettings({ isSignUpOpen: true, updateCheck: "daily" })).toEqual({
      isSignUpOpen: true,
      isPlaygroundOpen: true,
      playgroundTableCap: null,
      isSnapshotExpiryOn: false,
      updateCheck: "daily",
    });
    expect(requests[0]?.path).toBe("/api/instance/settings");
    expect(requests[0]?.init.method).toBe("PUT");
    expect(new Headers(requests[0]?.init.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({
      sign_up_open: true,
      update_check: "daily",
    });

    await client.saveSettings({ updateCheck: "manual" });
    expect(JSON.parse(String(requests[1]?.init.body))).toEqual({ update_check: "manual" });

    await client.saveSettings({ isPlaygroundOpen: false });
    expect(JSON.parse(String(requests[2]?.init.body))).toEqual({ playground_open: false });
  });

  test("PG-02.1 the table cap is read and saved as a number, or null for none", async () => {
    const { client, requests } = fakeFetch([
      jsonResponse(200, { playground_table_cap: 25 }),
      jsonResponse(200, { playground_table_cap: null }),
    ]);

    expect((await client.saveSettings({ playgroundTableCap: 25 })).playgroundTableCap).toBe(25);
    expect((await client.saveSettings({ playgroundTableCap: null })).playgroundTableCap).toBeNull();
    expect(requests.map(({ init }) => JSON.parse(String(init.body)))).toEqual([
      { playground_table_cap: 25 },
      { playground_table_cap: null },
    ]);
  });

  test("PG-05.1 the snapshot expiry is read and saved under its API key", async () => {
    const { client, requests } = fakeFetch([jsonResponse(200, { snapshot_expiry: true })]);

    expect((await client.saveSettings({ isSnapshotExpiryOn: true })).isSnapshotExpiryOn).toBe(true);
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({ snapshot_expiry: true });
  });

  test("SV-05.1 a refused value comes back under its API key", async () => {
    const { client } = fakeFetch([
      jsonResponse(422, {
        error: {
          code: "invalid_fields",
          message: "Some fields are not valid.",
          fields: {
            update_check: { code: "update_check_invalid", message: "Choose off, manual or daily." },
          },
        },
      }),
    ]);

    const error = await caughtError(client.saveSettings({ updateCheck: "daily" }));
    expect(error.code).toBe("invalid_fields");
    expect(error.status).toBe(422);
    expect(error.fields).toEqual({
      update_check: { code: "update_check_invalid", message: "Choose off, manual or daily." },
    });
  });

  test("SV-05.1 a member is refused with forbidden and a lost connection is unreachable", async () => {
    const { client } = fakeFetch([
      jsonResponse(403, { error: { code: "forbidden", message: "Only the admin can do this." } }),
      new TypeError("Failed to fetch"),
    ]);

    const forbidden = await caughtError(client.readSettings());
    expect(forbidden.code).toBe("forbidden");
    expect(forbidden.status).toBe(403);
    const unreachable = await caughtError(client.readSettings());
    expect(unreachable.code).toBe(unreachableCode);
    expect(unreachable.message).toBe(clientMessages.unreachable);
  });
});
