// The update check client on a fake `fetch` that records each request and answers from a list.
import { describe, expect, test } from "vitest";

import { AuthRequestError } from "./server-api-request";
import { UpdateCheckClient } from "./update-check-client";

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
  return { requests, client: new UpdateCheckClient(clientMessages, fetchFunction) };
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function statusAnswer(result: unknown) {
  return jsonResponse(200, {
    mode: "manual",
    running_version: "0.3.0",
    channel: "stable",
    install_method: "docker",
    result,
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

describe("the update check client", () => {
  test("SV-08.6 reading the status maps every result kind", async () => {
    const { client, requests } = fakeFetch([
      statusAnswer(null),
      statusAnswer({ kind: "development_build" }),
      statusAnswer({ kind: "latest", checked_at: "2026-12-16T10:00:00Z" }),
      statusAnswer({ kind: "failed", checked_at: "2026-12-16T11:00:00Z" }),
    ]);

    expect(await client.readStatus()).toEqual({
      mode: "manual",
      runningVersion: "0.3.0",
      channel: "stable",
      installMethod: "docker",
      result: null,
    });
    expect((await client.readStatus()).result).toEqual({ kind: "developmentBuild" });
    expect((await client.readStatus()).result).toEqual({
      kind: "latest",
      checkedAt: "2026-12-16T10:00:00Z",
    });
    expect((await client.readStatus()).result).toEqual({
      kind: "failed",
      checkedAt: "2026-12-16T11:00:00Z",
    });
    expect(requests[0]?.path).toBe("/api/instance/update-check");
    expect(requests[0]?.init.method).toBe("GET");
    expect(requests[0]?.init.body).toBeUndefined();
  });

  test("SV-08.6 checking now posts and keeps a newer release's notes text as it is", async () => {
    const notes = "## Fixed\n\n<b>bold</b> & <script>alert(1)</script>";
    const { client, requests } = fakeFetch([
      statusAnswer({
        kind: "newer_release",
        checked_at: "2026-12-16T10:00:00Z",
        version: "0.3.1",
        published_at: "2026-12-15T09:00:00Z",
        notes,
        url: "https://github.com/shibbirweb/dbtablesketch/releases/tag/v0.3.1",
      }),
    ]);

    expect((await client.checkNow()).result).toEqual({
      kind: "newerRelease",
      checkedAt: "2026-12-16T10:00:00Z",
      version: "0.3.1",
      publishedAt: "2026-12-15T09:00:00Z",
      notes,
      url: "https://github.com/shibbirweb/dbtablesketch/releases/tag/v0.3.1",
    });
    expect(requests[0]?.path).toBe("/api/instance/update-check");
    expect(requests[0]?.init.method).toBe("POST");
  });

  test("SV-08.6 a release page that is not an https URL is dropped", async () => {
    const { client } = fakeFetch([
      statusAnswer({
        kind: "newer_release",
        checked_at: "2026-12-16T10:00:00Z",
        version: "0.3.1",
        published_at: "2026-12-15T09:00:00Z",
        notes: "",
        url: "javascript:alert(1)",
      }),
    ]);

    expect((await client.readStatus()).result).toMatchObject({ kind: "newerRelease", url: "" });
  });

  test("SV-08.6 an unknown kind, channel or install method reads safely", async () => {
    const { client } = fakeFetch([
      jsonResponse(200, {
        mode: "weekly",
        channel: "nightly",
        install_method: "snap",
        result: { kind: "something_new" },
      }),
    ]);

    expect(await client.readStatus()).toEqual({
      mode: "off",
      runningVersion: "",
      channel: "dev",
      installMethod: "binary",
      result: null,
    });
  });

  test("SV-08.8 a member is refused with forbidden", async () => {
    const { client } = fakeFetch([
      jsonResponse(403, { error: { code: "forbidden", message: "Only the admin can do this." } }),
      jsonResponse(403, { error: { code: "forbidden", message: "Only the admin can do this." } }),
    ]);

    const readRefused = await caughtError(client.readStatus());
    expect(readRefused.code).toBe("forbidden");
    expect(readRefused.status).toBe(403);
    const checkRefused = await caughtError(client.checkNow());
    expect(checkRefused.code).toBe("forbidden");
  });
});
