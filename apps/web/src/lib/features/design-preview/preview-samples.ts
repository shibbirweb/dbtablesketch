// The sample diagrams the design preview opens, by diagram id (feature 13). Both open in the same
// preview editor with the same components; only their data differs. The start page lists them
// in features/diagrams/sample-diagrams.ts.
import { blogSample } from "./sample-blog.ts";
import { onlineShopSample, type SampleDiagramData } from "./sample-schema.ts";

const samplesById: Record<string, () => SampleDiagramData> = {
  "online-shop": onlineShopSample,
  blog: blogSample,
};

export function previewSampleFor(diagramId: string): SampleDiagramData {
  return (samplesById[diagramId] ?? onlineShopSample)();
}
