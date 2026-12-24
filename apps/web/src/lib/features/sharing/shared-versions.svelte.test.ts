// The list of a shared diagram's versions on a pretend server (VH-06.1).
import { expect, test } from "vitest";

import type { VersionSummary } from "#lib/storage/version-storage.ts";

import { SharedVersions } from "./shared-versions.svelte.ts";

const version = (id: string): VersionSummary => ({
  id,
  name: id,
  note: "",
  taggedAt: "2026-12-24T10:00:00Z",
  revision: null,
  author: null,
});

function versionsAnswering(answers: (() => Promise<VersionSummary[] | null>)[]) {
  return new SharedVersions({
    list: () => answers.shift()!(),
    read: async () => null,
    addressOf: (versionId) => versionId,
  });
}

test("VH-06.1 a failed or refused reading says why and keeps the versions read before", async () => {
  const shared = versionsAnswering([
    async () => [version("first")],
    () => Promise.reject(new Error("No answer.")),
    async () => null,
    async () => [],
  ]);
  const loading = shared.load();
  expect(shared.isLoading).toBe(true);
  await loading;
  expect(shared.isLoading).toBe(false);
  expect(shared.versions).toEqual([version("first")]);

  await shared.load();
  expect(shared.problem).toBe("No answer.");
  expect(shared.versions).toEqual([version("first")]);
  await shared.load();
  expect(shared.problem).toBe("This diagram is not shared.");
  await shared.load();
  expect(shared.problem).toBeNull();
  expect(shared.versions).toEqual([]);
});

test("VH-06.1 of two readings at once the later one counts", async () => {
  let answerFirst: (versions: VersionSummary[]) => void = () => {};
  const shared = versionsAnswering([
    () => new Promise((resolve) => (answerFirst = resolve)),
    async () => [version("newer")],
  ]);
  const first = shared.load();
  await shared.load();
  answerFirst([version("older")]);
  await first;
  expect(shared.versions).toEqual([version("newer")]);
  expect(shared.isLoading).toBe(false);
});
