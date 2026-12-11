// The real canvas's name-only level matches the design preview (PF-01.2, CV-19.4, D3 and D8 of
// the large diagram plan): below 25% every table is its header card and every line keeps its
// ends and label, so the real canvas at 10% is compared pixel by pixel with the preview at 10%
// (its lowest zoom step) with Table names only chosen, both preview samples, light and dark:
// every table, group, note and line. Where two or more lines end on one table's header, up to 2
// pixels may differ in a small square (D9, `acceptedLineEndPixels`).
import { test } from "@playwright/test";

import {
  type ComparisonLevel,
  compareEveryObject,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  paritySamples,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

/** 10%: the preview's lowest step, seven presses of `-` after Ctrl+0. */
const nameOnlyLevel: ComparisonLevel = {
  name: "10%",
  zoom: 0.1,
  zoomOutPresses: 7,
  isKeysLevel: false,
  isNameOnlyLevel: true,
  acceptsGroupDifference: false,
  acceptsSharedLineEndDifference: true,
};

for (const sample of paritySamples) {
  for (const theme of themes) {
    test(`PF-01.2 the ${sample.name} at the name-only level matches the design preview's Table names only at 10% in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const { preview, real, close } = await openBoth(browser, sample.id, theme, nameOnlyLevel);
      expectNoDifferences(
        await compareEveryObject(testInfo, preview, real, sample.id, nameOnlyLevel),
      );
      await close();
    });
  }
}
