// Who can look at the open diagram (SH-02): shown at once, sent, and put back when refused.
import { expect, test, vi } from "vitest";

import type { DiagramVisibility, StoredAccess } from "#lib/storage/server-storage.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import { DiagramAccess } from "./diagram-access.svelte.ts";

/** A server whose answers the test gives, in the order the requests came. */
function setUp(stored: StoredAccess | null = { visibility: "private", shareId: null }) {
  const answers: { answer: (access: StoredAccess) => void; refuse: (error: Error) => void }[] = [];
  const request = () =>
    new Promise<StoredAccess>((resolve, reject) => {
      answers.push({ answer: resolve, refuse: reject });
    });
  const setVisibility = vi.fn<(visibility: DiagramVisibility) => Promise<StoredAccess>>(request);
  const makeNewLink = vi.fn(request);
  const access = new DiagramAccess({ setVisibility, makeNewLink });
  access.take(stored);
  return { access, answers, setVisibility, makeNewLink };
}

const publicAs = (shareId: string): StoredAccess => ({ visibility: "public", shareId });

test("SH-02.2 a choice shows at once, and its link once the server has answered", async () => {
  const { access, answers, setVisibility } = setUp();
  const choosing = access.choose("public");
  expect(access.visibility).toBe("public");
  expect(access.shareId).toBeNull();
  expect(access.isChanging).toBe(true);
  answers[0]!.answer(publicAs("first"));
  expect(await choosing).toBeNull();
  expect(access.shareId).toBe("first");
  expect(access.isChanging).toBe(false);
  expect(setVisibility.mock.calls).toEqual([["public"]]);
});

test("SH-02.2 a refused choice goes back, with the reason", async () => {
  const { access, answers } = setUp(publicAs("first"));
  const choosing = access.choose("private");
  expect(access.visibility).toBe("private");
  expect(access.shareId).toBeNull();
  answers[0]!.refuse(new StorageError("offline", "No connection."));
  expect((await choosing)?.message).toBe("No connection.");
  expect(access.visibility).toBe("public");
  expect(access.shareId).toBe("first");
});

test("SH-02.2 a choice made while another is on its way is sent after it, the last one wins", async () => {
  const { access, answers, setVisibility } = setUp();
  const choosing = access.choose("public");
  expect(await access.choose("private")).toBeNull();
  expect(access.visibility).toBe("private");
  // What was read before the choice does not replace it.
  access.take(publicAs("older"));
  expect(access.visibility).toBe("private");
  answers[0]!.answer(publicAs("first"));
  await vi.waitFor(() => expect(answers).toHaveLength(2));
  answers[1]!.answer({ visibility: "private", shareId: null });
  expect(await choosing).toBeNull();
  expect(access.visibility).toBe("private");
  expect(setVisibility.mock.calls).toEqual([["public"], ["private"]]);
});

test("SH-02.2 the choice it already has is not sent", async () => {
  const { access, setVisibility } = setUp(publicAs("first"));
  expect(await access.choose("public")).toBeNull();
  expect(setVisibility).not.toHaveBeenCalled();
  expect(access.isChanging).toBe(false);
});

test("SH-02.4 a new link takes the old one's place, and a failure keeps the old one", async () => {
  const { access, answers } = setUp(publicAs("first"));
  const making = access.makeNewLink();
  answers[0]!.answer(publicAs("second"));
  expect(await making).toBeNull();
  expect(access.shareId).toBe("second");

  const failing = access.makeNewLink();
  answers[1]!.refuse(new StorageError("offline", "No connection."));
  expect((await failing)?.message).toBe("No connection.");
  expect(access.shareId).toBe("second");
});

test("SH-02.4 a new link for a diagram made private elsewhere shows it private", async () => {
  const { access, answers } = setUp(publicAs("first"));
  const making = access.makeNewLink();
  answers[0]!.refuse(new StorageError("failed", "Private.", { serverCode: "diagram_private" }));
  expect((await making)?.message).toBe("Private.");
  expect(access.visibility).toBe("private");
});

test("SH-02.1 a diagram that is not on the server has no access to choose", async () => {
  const { access, setVisibility } = setUp(null);
  expect(access.visibility).toBeNull();
  expect(await access.choose("public")).toBeNull();
  expect(access.visibility).toBeNull();
  expect(setVisibility).not.toHaveBeenCalled();
  // Its first save puts it there.
  access.take({ visibility: "private", shareId: null });
  expect(access.visibility).toBe("private");
});
