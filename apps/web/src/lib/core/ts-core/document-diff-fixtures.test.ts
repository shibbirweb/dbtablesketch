// The shared pairs for `diff` (VH-05.1, packages/core-protocol/fixtures/document-diff/): comparing
// `<case>.base.dbts.json` with `<case>.other.dbts.json` must give exactly `<case>.diff.json`. The
// Rust core's test (crates/dbtablesketch-core/tests/document_diff_fixtures.rs) and the WebAssembly
// core's (../document-diff-equal-results.test.ts) read the same files.
//
// WRITE_DOCUMENT_DIFF_FIXTURES=1 writes the expected answers again; read them before committing.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

import type { RequestResult } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { diffFiles } from "./document-diff";

type DiffResult = RequestResult<"diff">;

const fixturesFolder = new URL(
  "../../../../../../packages/core-protocol/fixtures/document-diff/",
  import.meta.url,
);

const caseNames = readdirSync(fixturesFolder)
  .filter((fileName) => fileName.endsWith(".base.dbts.json"))
  .map((fileName) => fileName.slice(0, -".base.dbts.json".length))
  .sort();

function fileBytes(caseName: string, side: "base" | "other"): ArrayBuffer {
  const bytes = readFileSync(new URL(`${caseName}.${side}.dbts.json`, fixturesFolder));
  return new Uint8Array(bytes).buffer;
}

function expectedText(caseName: string): string {
  return readFileSync(new URL(`${caseName}.diff.json`, fixturesFolder), "utf8");
}

/** A result's objects as text without order, to compare the two directions. */
function sortedTexts(objects: readonly unknown[]): string[] {
  return objects.map((object) => JSON.stringify(object)).sort();
}

describe("shared pairs of documents", () => {
  if (process.env.WRITE_DOCUMENT_DIFF_FIXTURES === "1") {
    for (const caseName of caseNames) {
      const answer = diffFiles(fileBytes(caseName, "base"), fileBytes(caseName, "other"));
      writeFileSync(
        new URL(`${caseName}.diff.json`, fixturesFolder),
        `${JSON.stringify(answer, null, 2)}\n`,
      );
    }
  }

  test("VH-05.1 there are at least eight pairs, and together they add, change and remove every kind", () => {
    expect(caseNames.length).toBeGreaterThanOrEqual(8);
    const answers = caseNames.map((caseName) => JSON.parse(expectedText(caseName)) as DiffResult);
    const everyKind = [
      "check",
      "column",
      "enum",
      "group",
      "index",
      "note",
      "relationship",
      "table",
    ];
    for (const part of ["added", "changed", "removed"] as const) {
      const kinds = new Set(answers.flatMap((answer) => answer[part].map(({ kind }) => kind)));
      expect([...kinds].sort(), part).toEqual(everyKind);
    }
  });

  for (const caseName of caseNames) {
    test(`VH-05.1 the difference of ${caseName} is the expected one`, () => {
      const answer = diffFiles(fileBytes(caseName, "base"), fileBytes(caseName, "other"));
      expect(`${JSON.stringify(answer, null, 2)}\n`).toBe(expectedText(caseName));
    });

    test(`VH-05.1 swapping the sides of ${caseName} gives the reverse`, () => {
      const answer = JSON.parse(expectedText(caseName)) as DiffResult;
      const swapped = diffFiles(fileBytes(caseName, "other"), fileBytes(caseName, "base"));
      expect(swapped.added).toEqual(answer.removed);
      expect(swapped.removed).toEqual(answer.added);
      const changesOf = (result: DiffResult, isReversed: boolean) =>
        sortedTexts(
          result.changed.map(({ kind, id, changes }) => ({
            kind,
            id,
            changes: changes.map(({ field, before, after }) =>
              isReversed ? [field, after, before] : [field, before, after],
            ),
          })),
        );
      expect(changesOf(swapped, true)).toEqual(changesOf(answer, false));
    });
  }
});
