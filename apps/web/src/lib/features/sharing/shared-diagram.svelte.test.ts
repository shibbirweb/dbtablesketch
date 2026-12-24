// When a shared diagram is asked for again (SH-03.6) and what each answer does (SH-03.7).
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";

import {
  checkEveryMilliseconds,
  SharedDiagram,
  type PageVisibility,
} from "./shared-diagram.svelte.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

const opened: SharedDiagram[] = [];
afterEach(() => {
  for (const sharedDiagram of opened.splice(0)) {
    sharedDiagram.close();
  }
  vi.useRealTimers();
});

/** A page whose visibility the test sets. */
class FakePage extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";

  become(visibilityState: DocumentVisibilityState): void {
    this.visibilityState = visibilityState;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

function revision(number: number): SharedDiagramAnswer {
  const bytes = new Uint8Array([number]).buffer;
  return { kind: "diagram", entityTag: `W/"${number}"`, diagramId: "shop", bytes };
}

function setUp(visibilityState: DocumentVisibilityState = "visible") {
  const page = new FakePage();
  page.visibilityState = visibilityState;
  const read = vi.fn(async (entityTag: string | null): Promise<SharedDiagramAnswer> =>
    entityTag === null ? revision(1) : { kind: "unchanged" },
  );
  const drawn: number[] = [];
  const draw = vi.fn(async (bytes: ArrayBuffer) => {
    drawn.push(new Uint8Array(bytes)[0]!);
  });
  const sharedDiagram = new SharedDiagram({
    read,
    draw,
    visibility: page as unknown as PageVisibility,
  });
  opened.push(sharedDiagram);
  return { page, read, draw, drawn, sharedDiagram };
}

const settle = () => vi.advanceTimersByTimeAsync(0);
const wait = (milliseconds: number) => vi.advanceTimersByTimeAsync(milliseconds);

test("SH-03.6 it is read at once, then asked with its tag every 30 seconds", async () => {
  const { read, drawn, sharedDiagram } = setUp();
  sharedDiagram.open();
  expect(sharedDiagram.state).toEqual({ kind: "opening" });
  await settle();
  expect(sharedDiagram.state).toEqual({ kind: "shown", diagramId: "shop" });
  await wait(checkEveryMilliseconds - 1);
  expect(read).toHaveBeenCalledTimes(1);
  await wait(1);
  expect(read.mock.calls).toEqual([[null], ['W/"1"']]);
  await wait(checkEveryMilliseconds);
  expect(read).toHaveBeenCalledTimes(3);
  expect(drawn).toEqual([1]);
});

test("SH-03.6 a newer revision is drawn, and its tag is the one asked with next", async () => {
  const { read, drawn, sharedDiagram } = setUp();
  sharedDiagram.open();
  await settle();
  read.mockResolvedValueOnce(revision(2));
  await wait(checkEveryMilliseconds);
  expect(drawn).toEqual([1, 2]);
  await wait(checkEveryMilliseconds);
  expect(read).toHaveBeenLastCalledWith('W/"2"');
});

test("SH-03.6 nothing is asked while the page is hidden, and at once when it is shown again", async () => {
  const { page, read, sharedDiagram } = setUp();
  sharedDiagram.open();
  await settle();
  await wait(10_000);
  page.become("hidden");
  await wait(10 * checkEveryMilliseconds);
  expect(read).toHaveBeenCalledTimes(1);
  page.become("visible");
  expect(read).toHaveBeenCalledTimes(2);
  await wait(checkEveryMilliseconds - 1);
  expect(read).toHaveBeenCalledTimes(2);
  await wait(1);
  expect(read).toHaveBeenCalledTimes(3);
});

test("SH-03.6 a tab opened in the background reads the diagram once and then waits", async () => {
  const { page, read, drawn, sharedDiagram } = setUp("hidden");
  sharedDiagram.open();
  await wait(5 * checkEveryMilliseconds);
  expect(drawn).toEqual([1]);
  expect(read).toHaveBeenCalledTimes(1);
  page.become("visible");
  expect(read).toHaveBeenCalledTimes(2);
});

test("SH-03.6 shown again during a slow check, it asks again after that one, never twice at a time", async () => {
  const { page, read, sharedDiagram } = setUp();
  sharedDiagram.open();
  await settle();
  let answerSlowCheck: (answer: SharedDiagramAnswer) => void = () => undefined;
  read.mockReturnValueOnce(new Promise((resolve) => (answerSlowCheck = resolve)));
  await wait(checkEveryMilliseconds);
  page.become("hidden");
  page.become("visible");
  expect(read).toHaveBeenCalledTimes(2);
  answerSlowCheck({ kind: "unchanged" });
  await settle();
  expect(read).toHaveBeenCalledTimes(3);
  await wait(checkEveryMilliseconds);
  expect(read).toHaveBeenCalledTimes(4);
});

test("SH-03.6 a failed check changes nothing on the page and is tried at the next turn", async () => {
  const { read, draw, drawn, sharedDiagram } = setUp();
  sharedDiagram.open();
  await settle();
  const { state } = sharedDiagram;
  read.mockRejectedValueOnce(new Error("No answer."));
  await wait(checkEveryMilliseconds);
  expect(sharedDiagram.state).toBe(state);
  // One that cannot be drawn is read again too, since its revision is not on the page.
  read.mockResolvedValueOnce(revision(2));
  draw.mockRejectedValueOnce(new Error("Too new."));
  await wait(checkEveryMilliseconds);
  expect(sharedDiagram.state).toBe(state);
  await wait(checkEveryMilliseconds);
  expect(read).toHaveBeenLastCalledWith('W/"1"');
  expect(drawn).toEqual([1]);
});

test("SH-03.6 a diagram that does not open says why and opens at a later turn", async () => {
  const { read, sharedDiagram } = setUp();
  read.mockRejectedValueOnce(new Error("No answer."));
  sharedDiagram.open();
  await settle();
  expect(sharedDiagram.state).toEqual({ kind: "not_opened", reason: "No answer." });
  await wait(checkEveryMilliseconds);
  expect(sharedDiagram.state).toEqual({ kind: "shown", diagramId: "shop" });
});

test("SH-03.7 not shared, when it opens or later, is said for good and never asked again", async () => {
  const first = setUp();
  first.read.mockResolvedValue({ kind: "not_shared" });
  first.sharedDiagram.open();
  await settle();
  expect(first.sharedDiagram.state).toEqual({ kind: "not_shared" });

  const later = setUp();
  later.sharedDiagram.open();
  await settle();
  later.read.mockResolvedValueOnce({ kind: "not_shared" });
  await wait(checkEveryMilliseconds);
  expect(later.sharedDiagram.state).toEqual({ kind: "not_shared" });
  for (const { page, read } of [first, later]) {
    const asked = read.mock.calls.length;
    page.become("hidden");
    page.become("visible");
    await wait(3 * checkEveryMilliseconds);
    expect(read).toHaveBeenCalledTimes(asked);
  }
});

test("a page that is left asks no more, and an answer on its way draws nothing", async () => {
  const { page, read, drawn, sharedDiagram } = setUp();
  sharedDiagram.open();
  sharedDiagram.close();
  await wait(3 * checkEveryMilliseconds);
  page.become("visible");
  expect(read).toHaveBeenCalledTimes(1);
  expect(drawn).toEqual([]);
});
