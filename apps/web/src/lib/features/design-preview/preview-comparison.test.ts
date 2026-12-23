// The design preview's pair is the one the core's `diff` is proven on (VH-05.1, VH-05.2).
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { newerShop, olderShop } from "./preview-comparison.ts";

/** What compare mode reads of a file: everything but its id, name, description and times. */
function comparedParts({ dialect, format_version, layout, schema, settings }: Diagram) {
  return { dialect, format_version, layout, schema, settings };
}

function readShop(side: "base" | "other"): Diagram {
  const file = new URL(
    `../../../../../../packages/core-protocol/fixtures/document-diff/online-shop.${side}.dbts.json`,
    import.meta.url,
  );
  return JSON.parse(readFileSync(file, "utf8"));
}

test("VH-05.2 the design preview compares the pair the core's difference is proven on", () => {
  expect(comparedParts(olderShop())).toEqual(comparedParts(readShop("base")));
  expect(comparedParts(newerShop(olderShop()))).toEqual(comparedParts(readShop("other")));
});
