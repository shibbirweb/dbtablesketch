// The sides of a comparison and what the selectors offer (VH-08.2).
import { describe, expect, test } from "vitest";

import type { VersionSummary } from "#lib/storage/version-storage.ts";

import {
  isCurrentASide,
  offeredVersions,
  sideChoices,
  sideFromKey,
  sideKey,
  sideName,
  swapSides,
  type CompareSide,
} from "./compare-side.ts";

const current: CompareSide = { kind: "current" };
const versionSide = (versionId: string): CompareSide => ({ kind: "version", versionId });

function version(id: string, name: string, taggedAt: string): VersionSummary {
  return { id, name, note: "", taggedAt, revision: null, author: null };
}
const draft = version("draft", "First draft", "2026-12-01T10:00:00Z");
const reviewed = version("reviewed", "Reviewed", "2026-12-10T10:00:00Z");
const released = version("released", "Released", "2026-12-20T10:00:00Z");

describe("the sides to compare", () => {
  test("VH-08.2 a selector offers the current diagram, then every version, newest first", () => {
    const choices = sideChoices([released, draft]);
    expect(choices.map(({ key }) => sideFromKey(key))).toEqual([
      current,
      versionSide("released"),
      versionSide("draft"),
    ]);
    expect(choices[0]?.label).toBe("Current diagram");
    expect(choices[2]?.label).toMatch(/^First draft, tagged .*2026/);
  });

  test("VH-08.2 a side is found again by its key, whatever the version's id is", () => {
    for (const side of [current, versionSide("draft"), versionSide("current")]) {
      expect(sideFromKey(sideKey(side))).toEqual(side);
    }
  });

  test("VH-08.2 Swap exchanges the sides", () => {
    const sides = { base: versionSide("draft"), other: current };
    expect(swapSides(sides)).toEqual({ base: current, other: versionSide("draft") });
    expect(swapSides(swapSides(sides))).toEqual(sides);
    expect(isCurrentASide(sides)).toBe(true);
    expect(isCurrentASide(swapSides(sides))).toBe(true);
    expect(isCurrentASide({ base: versionSide("draft"), other: versionSide("draft") })).toBe(false);
  });

  test("VH-08.2 a version that left the list is offered only while it is a side", () => {
    const knownVersions = new Map([draft, reviewed, released].map((known) => [known.id, known]));
    const offeredIds = (sides: CompareSide[]) =>
      offeredVersions([released, draft], knownVersions, sides).map(({ id }) => id);
    expect(offeredIds([current, versionSide("draft")])).toEqual(["released", "draft"]);
    expect(offeredIds([versionSide("reviewed"), versionSide("reviewed")])).toEqual([
      "released",
      "reviewed",
      "draft",
    ]);
    expect(sideName(versionSide("reviewed"), [released, reviewed])).toBe("Reviewed");
    expect(sideName(current, [])).toBe("the current diagram");
  });
});
