// The shared source link (SV-09.2, SV-09.3): the build's link, then the server's, asked once.
import { describe, expect, test } from "vitest";

import type { PublicInstance } from "#lib/server-api/auth-client.ts";

import { SourceLink } from "./source-link.svelte.ts";

const buildSourceUrl = `https://github.com/shibbirweb/dbtablesketch/tree/${"a".repeat(40)}`;

/** A reader that answers each call with the next answer and counts the calls. */
function readerAnswering(answers: Array<PublicInstance | Error>) {
  const calls = { count: 0 };
  const readPublicInstance = async () => {
    calls.count += 1;
    const answer = answers.shift();
    if (answer === undefined || answer instanceof Error) {
      throw answer ?? new Error("no answer left");
    }
    return answer;
  };
  return { calls, readPublicInstance };
}

describe("SourceLink", () => {
  test("SV-09.2 the static build keeps its own link and asks no server", async () => {
    const sourceLink = new SourceLink(buildSourceUrl, null);
    await sourceLink.askServer();
    expect(sourceLink.url).toBe(buildSourceUrl);
  });

  test("SV-09.3 server mode takes the server's link and asks only once", async () => {
    const { calls, readPublicInstance } = readerAnswering([
      { isSignUpOpen: false, sourceUrl: "https://git.example.com/fork" },
    ]);
    const sourceLink = new SourceLink(buildSourceUrl, readPublicInstance);
    expect(sourceLink.url).toBe(buildSourceUrl);
    await Promise.all([sourceLink.askServer(), sourceLink.askServer()]);
    await sourceLink.askServer();
    expect(sourceLink.url).toBe("https://git.example.com/fork");
    expect(calls.count).toBe(1);
  });

  test("SV-09.3 a failed answer or one without a link keeps the build's link", async () => {
    const failing = new SourceLink(
      buildSourceUrl,
      readerAnswering([new Error("offline")]).readPublicInstance,
    );
    await failing.askServer();
    expect(failing.url).toBe(buildSourceUrl);

    const withoutLink = new SourceLink(
      buildSourceUrl,
      readerAnswering([{ isSignUpOpen: true, sourceUrl: null }]).readPublicInstance,
    );
    await withoutLink.askServer();
    expect(withoutLink.url).toBe(buildSourceUrl);
  });
});
