// Writes the design preview's samples as diagram files for the pixel comparison (CV-19.3):
// `fixtures/online-shop.dbts.json` and `fixtures/blog.dbts.json`. Run it after changing a sample
// in `features/design-preview/` (from apps/web: `bun tests/design-parity/build-preview-fixtures.ts`);
// `preview-fixtures.test.ts` fails until the files match the samples again.
import { writeFileSync } from "node:fs";

import { writeDiagramFile } from "@dbtablesketch/file-format";

import { buildPreviewFixture, previewFixtures, type PreviewSampleId } from "./preview-fixtures.ts";

for (const sampleId of Object.keys(previewFixtures) as PreviewSampleId[]) {
  const target = new URL(`./fixtures/${previewFixtures[sampleId].fileName}`, import.meta.url);
  writeFileSync(target, writeDiagramFile(buildPreviewFixture(sampleId)));
  console.log(`Wrote ${target.pathname}`);
}
