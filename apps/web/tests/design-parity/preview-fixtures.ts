// The design preview's two samples (`features/design-preview/sample-schema.ts` and
// `sample-blog.ts`) as diagram files for the real editor (CV-19.3, 11-ui-architecture.md, Design
// preview parity): the same tables, columns, colors, positions, widths, groups, notes and lines,
// with the preview's own ids, so both canvases can be compared object by object. A line's bend
// (RL-09.2) or hand-shaped route (RL-12), a reversed flow (RL-04.2) and a locked table (TB-14)
// are kept.
// `build-preview-fixtures.ts` writes the files; `preview-fixtures.test.ts` fails when a sample
// changed and the files were not rebuilt.
import type { Diagram } from "@dbtablesketch/core-protocol";

import { blogSample } from "#lib/features/design-preview/sample-blog.ts";
import {
  onlineShopSample,
  type SampleDiagramData,
} from "#lib/features/design-preview/sample-schema.ts";
import { documentFromSample } from "#lib/features/design-preview/preview-document.ts";

export type PreviewSampleId = "online-shop" | "blog";

/** Each fixture: the preview's sample, the diagram's id and name in the real editor. */
export const previewFixtures: Record<
  PreviewSampleId,
  { sample: () => SampleDiagramData; diagramId: string; diagramName: string; fileName: string }
> = {
  "online-shop": {
    sample: onlineShopSample,
    diagramId: "design-parity-online-shop",
    diagramName: "Online shop",
    fileName: "online-shop.dbts.json",
  },
  blog: {
    sample: blogSample,
    diagramId: "design-parity-blog",
    diagramName: "Blog",
    fileName: "blog.dbts.json",
  },
};

/** The preview's sample as a diagram of the current file format. */
export function buildPreviewFixture(sampleId: PreviewSampleId): Diagram {
  const fixture = previewFixtures[sampleId];
  return documentFromSample(fixture.sample(), {
    id: fixture.diagramId,
    name: fixture.diagramName,
    description: "The design preview's sample, for the pixel comparison (CV-19.3).",
  });
}
