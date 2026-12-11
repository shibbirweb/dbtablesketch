// The exported image matches the canvas pixel for pixel (EX-07.2; 11-ui-architecture.md, Image
// export): the real editor's Online docs SVG of each preview sample, light and dark, compared
// object by object with the design preview at 100% (which the real canvas matches, CV-19.3), as
// the parity tests compare the real canvas. Only anti-aliased edge pixels may differ, and a few
// pixels in each table, group and note corner, each crow's foot and each line bend (D18,
// `acceptedImageAreas` in design-parity-pages.ts).
import { test } from "@playwright/test";

import { downloadDiagramSvg, openExportedImage } from "./design-parity-image-pages";
import {
  comparisonLevels,
  compareEveryObject,
  expectNoDifferences,
  openBoth,
  paritySamples,
  parityPageOptions,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

for (const sample of paritySamples) {
  for (const theme of themes) {
    test(`EX-07.2 the Online docs image of the ${sample.name} matches the canvas in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const level = comparisonLevels[0]!;
      const { preview, real, close } = await openBoth(browser, sample.id, theme, level);
      // The image shows the schema, not the editor's issues, so the preview's badges are left
      // out of this comparison.
      await preview.page.addStyleTag({
        content: "[data-issue-badge] { display: none !important; }",
      });
      await preview.page.waitForTimeout(150);
      const svg = await downloadDiagramSvg(real);
      const { image, close: closeImage } = await openExportedImage(browser, theme, svg, preview);
      expectNoDifferences(await compareEveryObject(testInfo, preview, image, sample.id, level));
      await closeImage();
      await close();
    });
  }
}
