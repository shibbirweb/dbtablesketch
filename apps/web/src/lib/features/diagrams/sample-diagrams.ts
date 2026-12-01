// The sample diagram the start page offers next to the diagrams saved in this browser (PG-08.2).
// It opens the editor's design preview on its in-memory sample, which is never saved. A build
// without the preview (vite.config.ts) offers no sample, and its bundle has none of the preview's
// code: the import below is removed with its branch.
import type { TableColorName } from "#lib/features/design-preview/sample-schema.ts";

export type SampleDiagramSummary = {
  id: string;
  name: string;
  dialect: string;
  tableCount: number;
  /** Small table outlines for the card's preview, in a 120 by 64 box. */
  thumbnailTables: { x: number; y: number; width: number; height: number; color: TableColorName }[];
};

export const sampleDiagrams: SampleDiagramSummary[] = __HAS_DESIGN_PREVIEW__
  ? [
      {
        id: "online-shop",
        name: "Online shop",
        dialect: "PostgreSQL",
        tableCount: 6,
        thumbnailTables: [
          { x: 6, y: 8, width: 30, height: 24, color: "blue" },
          { x: 46, y: 6, width: 30, height: 28, color: "teal" },
          { x: 86, y: 12, width: 28, height: 24, color: "teal" },
          { x: 48, y: 40, width: 28, height: 20, color: "amber" },
          { x: 8, y: 42, width: 26, height: 16, color: "violet" },
        ],
      },
    ]
  : [];

export function sampleDiagramName(diagramId: string): string | undefined {
  return sampleDiagrams.find((diagram) => diagram.id === diagramId)?.name;
}

/** Loads the design preview's editor; undefined in a build without the preview. */
export const loadPreviewEditor = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-editor.svelte")
  : undefined;
