// Choosing both sides (VH-08.2): every pair the core's `diff` is proven on, swapped, and what is
// shown while another pair is on its way or cannot be read. The app's own core answers `diff`.
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";

import { startCoreWorker, type CoreClient } from "#lib/core";

import { comparePair, pairNames, readPairSide } from "./compare-fixtures.ts";
import { swapSides, type CompareSide, type CompareSides } from "./compare-side.ts";
import { ComparedPair } from "./compared-pair.svelte.ts";

let client: CoreClient;
beforeAll(() => {
  client = startCoreWorker();
});
afterAll(() => {
  client.close();
});
const diffFiles = (base: ArrayBuffer, other: ArrayBuffer) =>
  client.request("diff", { base: base.slice(0), other: other.slice(0) });

const current: CompareSide = { kind: "current" };
const draft: CompareSide = { kind: "version", versionId: "draft" };
const reviewed: CompareSide = { kind: "version", versionId: "reviewed" };
const draftWithCurrent: CompareSides = { base: draft, other: current };

function setUp(pairName = "online-shop") {
  const readSide = vi.fn(async (side: CompareSide): Promise<ArrayBuffer | string> =>
    readPairSide(pairName, side.kind === "current" ? "other" : "base"),
  );
  const session = {
    diff: vi.fn(diffFiles),
    open: vi.fn(async () => ({
      document_id: "both-sides",
      read_only: false,
      warnings: [],
    })),
  };
  const onNewPair = vi.fn();
  const onRefused = vi.fn();
  const pair = new ComparedPair({
    session: session as never,
    started: Promise.resolve(),
    readSide,
    onNewPair,
    onRefused,
  });
  return { pair, readSide, session, onNewPair, onRefused };
}

/** A read that is answered when the test says so. */
function delayedRead() {
  let answer: (file: ArrayBuffer | string) => void = () => {};
  const reading = new Promise<ArrayBuffer | string>((resolve) => (answer = resolve));
  return { reading, answer };
}

describe("choosing both sides", () => {
  for (const pairName of pairNames) {
    test(`VH-08.2 swapping ${pairName} turns the added into the removed and the reverse`, async () => {
      const { pair } = setUp(pairName);
      await pair.choose(draftWithCurrent);
      const before = pair.shown!.comparison;
      expect(before.counts).toEqual(comparePair(pairName).counts);
      await pair.choose(swapSides(pair.chosen));
      const after = pair.shown!.comparison;
      expect(after.counts).toEqual({
        added: before.counts.removed,
        changed: before.counts.changed,
        removed: before.counts.added,
      });
      const idsOf = (comparison: typeof before, mark: string) =>
        comparison.changes
          .filter((change) => change.mark === mark)
          .map(({ object }) => `${object.kind} ${object.id}`)
          .sort();
      expect(idsOf(after, "added")).toEqual(idsOf(before, "removed"));
      expect(idsOf(after, "removed")).toEqual(idsOf(before, "added"));
      expect(idsOf(after, "changed")).toEqual(idsOf(before, "changed"));
    });
  }

  test("VH-08.2 the same side twice is read once and has no differences", async () => {
    const { pair, readSide } = setUp();
    await pair.choose({ base: current, other: current });
    expect(readSide).toHaveBeenCalledTimes(1);
    expect(pair.shown?.comparison.changes).toEqual([]);
  });

  test("VH-08.2 the current diagram is read again each time", async () => {
    const { pair, readSide } = setUp();
    await pair.choose(draftWithCurrent);
    await pair.choose(swapSides(draftWithCurrent));
    expect(readSide.mock.calls.filter(([side]) => side.kind === "current")).toHaveLength(2);
  });

  test("VH-08.2 the pair on the screen stays until the next one is ready", async () => {
    const { pair, readSide, onNewPair } = setUp();
    await pair.choose(draftWithCurrent);
    const { shown } = pair;
    const { reading, answer } = delayedRead();
    readSide.mockReturnValueOnce(reading);
    const choosing = pair.choose({ base: reviewed, other: current });
    expect(pair.chosen.base).toEqual(reviewed);
    expect(pair.isComparing).toBe(true);
    expect(pair.shown).toBe(shown);
    expect(onNewPair).toHaveBeenCalledTimes(1);
    answer(readPairSide("online-shop", "base"));
    await choosing;
    expect(pair.isComparing).toBe(false);
    expect(pair.shown?.sides.base).toEqual(reviewed);
    expect(onNewPair).toHaveBeenCalledTimes(2);
  });

  test("VH-08.2 an answer for an earlier choice is dropped, also between comparing and opening", async () => {
    const { pair, readSide, session } = setUp();
    const { reading, answer } = delayedRead();
    readSide.mockReturnValueOnce(reading);
    const first = pair.choose({ base: reviewed, other: current });
    await pair.choose(draftWithCurrent);
    answer(readPairSide("online-shop", "base"));
    await first;
    expect(pair.shown?.sides).toEqual(draftWithCurrent);
    expect(session.diff).toHaveBeenCalledTimes(1);

    let later: Promise<void> | undefined;
    session.diff.mockImplementationOnce(async (base, other) => {
      later = pair.choose({ base: draft, other: draft });
      return diffFiles(base, other);
    });
    await pair.choose(swapSides(draftWithCurrent));
    await later;
    expect(session.open).toHaveBeenCalledTimes(2);
    expect(pair.shown?.sides).toEqual({ base: draft, other: draft });
    expect(pair.isComparing).toBe(false);
  });

  test("VH-08.2 a pair already opened is shown, so a later choice that fails goes back to it", async () => {
    const { pair, readSide, session, onRefused } = setUp();
    await pair.choose(draftWithCurrent);
    let later: Promise<void> | undefined;
    session.open.mockImplementationOnce(async () => {
      readSide.mockResolvedValueOnce("This version is gone.");
      later = pair.choose({ base: reviewed, other: current });
      return { document_id: "both-sides", read_only: false, warnings: [] };
    });
    const swapped = swapSides(draftWithCurrent);
    await pair.choose(swapped);
    await later;
    expect(onRefused).toHaveBeenCalledWith("This version is gone.");
    expect(pair.shown?.sides).toEqual(swapped);
    expect(pair.chosen).toEqual(swapped);
  });

  test("VH-08.2 a side that cannot be read is taken back and says why", async () => {
    const { pair, readSide, onRefused } = setUp();
    await pair.choose(draftWithCurrent);
    const { shown } = pair;
    readSide.mockResolvedValueOnce("This version is gone.");
    await pair.choose({ base: reviewed, other: current });
    expect(onRefused).toHaveBeenCalledExactlyOnceWith("This version is gone.");
    expect(pair.chosen).toEqual(draftWithCurrent);
    expect(pair.shown).toBe(shown);
    expect(pair.isComparing).toBe(false);
    expect(pair.problem).toBeNull();
  });

  test("VH-08.2 with nothing to go back to the reason is on the screen, until another choice", async () => {
    const { pair, readSide, onRefused } = setUp();
    readSide.mockResolvedValueOnce("This version is gone.");
    await pair.choose({ base: reviewed, other: current });
    expect(pair.problem).toBe("This version is gone.");
    expect(onRefused).not.toHaveBeenCalled();
    await pair.choose(draftWithCurrent);
    expect(pair.problem).toBeNull();
    expect(pair.shown?.sides).toEqual(draftWithCurrent);
  });

  test("VH-05.4 nothing is shown after compare mode was left", async () => {
    const { pair, session } = setUp();
    const choosing = pair.choose(draftWithCurrent);
    pair.close();
    await choosing;
    expect(session.open).not.toHaveBeenCalled();
    expect(pair.shown).toBeNull();
  });
});
