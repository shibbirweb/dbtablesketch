// The pairs of files the core's `diff` is proven on (packages/core-protocol/fixtures/document-diff/),
// compared as compare mode does it. For tests only.
import { readdirSync, readFileSync } from "node:fs";

import { compareSides, type Comparison } from "./compare-marks.ts";

const pairsFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/document-diff/",
  import.meta.url,
);

export const pairNames = readdirSync(pairsFolder)
  .filter((fileName) => fileName.endsWith(".diff.json"))
  .map((fileName) => fileName.replace(".diff.json", ""));

export function comparePair(pairName: string): Comparison {
  const readBytes = (side: string) =>
    new Uint8Array(readFileSync(new URL(`${pairName}.${side}.dbts.json`, pairsFolder))).buffer;
  const difference = JSON.parse(
    readFileSync(new URL(`${pairName}.diff.json`, pairsFolder), "utf8"),
  );
  return compareSides(readBytes("base"), readBytes("other"), difference);
}
