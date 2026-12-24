// The order of the move's steps (PG-03.2) and what each failure leaves behind (PG-03.3), on fakes
// that note every call.
import { describe, expect, test } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import { saveToAccount, type AccountMove } from "./save-to-account.ts";

const blogId = (JSON.parse(blogFileText) as { id: string }).id;
const blogBytes = new TextEncoder().encode(blogFileText).buffer as ArrayBuffer;

type MoveSetup = {
  isSignedIn?: boolean;
  isBackFromSigningIn?: boolean;
  /** How many versions the browser has, or why they cannot be listed. */
  versions?: number | StorageError;
  isGoingOnWithoutVersions?: boolean;
  /** What the server answers to each create, in order; it takes the diagram once they run out. */
  createProblems?: Error[];
  draftProblem?: Error;
  removeProblem?: Error;
};

function setUpMove(setup: MoveSetup = {}) {
  const steps: string[] = [];
  const sent: { diagramId: string; text: string }[] = [];
  const createProblems = [...(setup.createProblems ?? [])];
  const note = (step: string, problem?: Error) => async () => {
    steps.push(step);
    if (problem) {
      throw problem;
    }
  };
  const versions = setup.versions ?? 0;
  const move: AccountMove = {
    diagramId: blogId,
    controller: {
      keepUnsavedChanges: note("keep changes", setup.draftProblem),
      stopWriting: note("stop writing"),
      resumeWriting: () => void steps.push("resume writing"),
      readOpenDocument: async () => blogBytes,
    },
    browserStorage: {
      diagrams: { remove: note("remove diagram", setup.removeProblem) },
      recoveryDrafts: { remove: note("remove draft") },
      fileLinks: { remove: note("remove file link") },
      versions: async () => ({
        list: async () => {
          if (versions instanceof StorageError) {
            throw versions;
          }
          return Array.from({ length: versions }, (_, position) => ({
            id: `version-${position}`,
            name: `Version ${position}`,
            note: "",
            taggedAt: "2026-12-24T00:00:00.000Z",
            revision: null,
            author: null,
          }));
        },
      }),
    },
    accountDiagrams: {
      create: async (diagramId, bytes) => {
        steps.push("create");
        sent.push({ diagramId, text: new TextDecoder().decode(bytes) });
        const problem = createProblems.shift();
        if (problem) {
          throw problem;
        }
      },
    },
    isSignedIn: async () => setup.isSignedIn ?? true,
    askAboutVersions: async (versionCount) => {
      steps.push(`ask about ${versionCount} versions`);
      return setup.isGoingOnWithoutVersions ?? true;
    },
    isBackFromSigningIn: setup.isBackFromSigningIn ?? false,
  };
  return { move, steps, sent };
}

const idTaken = new StorageError("exists", "This id is taken.");

describe("a move that works", () => {
  test("PG-03.2 the browser's copy goes only after the server has the same bytes", async () => {
    const { move, steps, sent } = setUpMove();
    expect(await saveToAccount(move)).toEqual({
      kind: "moved",
      diagramId: blogId,
      browserCopy: "removed",
    });
    expect(steps).toEqual(["keep changes", "create", "stop writing", "remove diagram"]);
    expect(sent).toEqual([{ diagramId: blogId, text: blogFileText }]);
  });

  test("PG-03.2 an id the server holds gives a new one, and nothing else changes", async () => {
    const { move, steps, sent } = setUpMove({ createProblems: [idTaken] });
    const outcome = await saveToAccount(move);
    const newId = sent[1]?.diagramId ?? "";
    expect(newId).not.toBe(blogId);
    expect(outcome).toEqual({ kind: "moved", diagramId: newId, browserCopy: "removed" });
    expect(sent[1]?.text).toBe(blogFileText.replace(blogId, newId));
    expect(steps.slice(-2)).toEqual(["stop writing", "remove diagram"]);
  });

  test("PG-03.2 a copy the browser does not remove is said, and the diagram still moved", async () => {
    const { move } = setUpMove({ removeProblem: new StorageError("failed", "No.") });
    expect(await saveToAccount(move)).toMatchObject({ kind: "moved", browserCopy: "not_removed" });
  });

  test("PG-03.4 a browser that stores nothing still sends the open document", async () => {
    const blocked = new StorageError("blocked", "No storage.");
    const { move, sent } = setUpMove({ draftProblem: blocked, versions: blocked });
    expect(await saveToAccount(move)).toMatchObject({ kind: "moved" });
    expect(sent).toHaveLength(1);
  });
});

describe("tagged versions", () => {
  test("PG-03.2 they are asked about first and stay, without the draft and the file link", async () => {
    const { move, steps } = setUpMove({ versions: 2 });
    expect(await saveToAccount(move)).toMatchObject({ browserCopy: "kept_for_versions" });
    expect(steps).toEqual([
      "ask about 2 versions",
      "keep changes",
      "create",
      "stop writing",
      "remove draft",
      "remove file link",
    ]);
  });

  test("PG-03.2 Cancel sends and removes nothing", async () => {
    const { move, steps } = setUpMove({ versions: 1, isGoingOnWithoutVersions: false });
    expect(await saveToAccount(move)).toEqual({ kind: "cancelled" });
    expect(steps).toEqual(["ask about 1 versions", "resume writing"]);
  });

  test("PG-03.1 the question is not asked again after signing in", async () => {
    const { move, steps } = setUpMove({ versions: 1, isBackFromSigningIn: true });
    expect(await saveToAccount(move)).toMatchObject({ browserCopy: "kept_for_versions" });
    expect(steps[0]).toBe("keep changes");
  });
});

describe("signed out", () => {
  test("PG-03.1 the changes are kept before the page is left, and nothing is sent", async () => {
    const { move, steps } = setUpMove({ isSignedIn: false });
    expect(await saveToAccount(move)).toEqual({ kind: "sign_in" });
    expect(steps).toEqual(["keep changes"]);
  });

  test("PG-03.3 changes the browser does not keep keep the page open", async () => {
    const full = new StorageError("full", "No room.");
    const { move, steps } = setUpMove({ isSignedIn: false, draftProblem: full });
    await expect(saveToAccount(move)).rejects.toBe(full);
    expect(steps).toEqual(["keep changes", "resume writing"]);
  });

  test("PG-03.3 back from signing in but still signed out, nothing is sent", async () => {
    const { move, steps } = setUpMove({ isSignedIn: false, isBackFromSigningIn: true });
    await expect(saveToAccount(move)).rejects.toThrow("You are not signed in.");
    expect(steps).toEqual(["resume writing"]);
  });
});

describe("a move that fails", () => {
  const serverProblem = new StorageError("failed", "Something went wrong.");
  const failures: [string, Error[]][] = [
    ["no answer", [new StorageError("offline", "Could not reach the server.")]],
    ["a server error", [serverProblem]],
    ["a server error under the new id", [idTaken, serverProblem]],
  ];
  for (const [failureName, createProblems] of failures) {
    test(`PG-03.3 ${failureName} removes nothing and gives the reason`, async () => {
      const { move, steps } = setUpMove({ createProblems });
      await expect(saveToAccount(move)).rejects.toBe(createProblems.at(-1));
      expect(steps).toEqual([
        "keep changes",
        ...createProblems.map(() => "create"),
        "resume writing",
      ]);
    });
  }

  test("PG-03.3 a diagram over the server's limit says its size", async () => {
    const tooLarge = new StorageError("failed", "This diagram is larger than this server takes.", {
      serverCode: "diagram_too_large",
    });
    const { move } = setUpMove({ createProblems: [tooLarge] });
    await expect(saveToAccount(move)).rejects.toThrow(
      /^This diagram is larger than this server takes\. It is [\d.]+ KB\.$/,
    );
  });
});
