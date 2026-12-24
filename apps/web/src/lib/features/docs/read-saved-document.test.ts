// Reading a saved diagram for its docs (DC-01.4), with the real core in a worker.
import { readFileSync } from "node:fs";

import { describe, expect, test, vi } from "vitest";

// app-info.ts reads the build's globals, which Vitest does not define.
vi.mock("#lib/app-info.ts", () => ({ appVersion: "test" }));

import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import { readSavedDocument } from "./read-saved-document.ts";

function fixtureBytes(path: string): ArrayBuffer {
  const file = readFileSync(
    new URL(`../../../../../../packages/file-format/fixtures/${path}`, import.meta.url),
  );
  return new Uint8Array(file).buffer;
}

/** Starts a real session and keeps it, to see that it was closed. */
function watchedSession() {
  const closed = vi.fn();
  const startSession = async (): Promise<CoreSession> => {
    const session = await startShortSession();
    const close = session.close.bind(session);
    session.close = () => {
      closed();
      close();
    };
    return session;
  };
  return { closed, startSession };
}

describe("reading a saved diagram for its docs", () => {
  test("DC-01.4 an older file is brought up to date, and the core is closed", async () => {
    const { closed, startSession } = watchedSession();
    const document = await readSavedDocument(
      async () => fixtureBytes("upgrade/blog-version-1.dbts.json"),
      startSession,
    );
    expect(document.format_version).toBe(6);
    expect(document.schema.tables).toHaveLength(2);
    expect(closed).toHaveBeenCalledOnce();
  });

  test("DC-01.4 a file of a newer app is shown as it is", async () => {
    const document = await readSavedDocument(async () =>
      fixtureBytes("newer/blog-version-7.dbts.json"),
    );
    expect(document.format_version).toBe(7);
    expect(document.schema.tables).toHaveLength(2);
  });

  test("DC-01.5 a diagram that is not there is told, and the core is closed", async () => {
    const { closed, startSession } = watchedSession();
    await expect(
      readSavedDocument(
        () => Promise.reject(new StorageError("not_found", "No such diagram")),
        startSession,
      ),
    ).rejects.toMatchObject({ problem: "not_found" });
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
  });
});
