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
        tableCount: 17,
        thumbnailTables: [
          { x: 31, y: 19, width: 13, height: 9, color: "blue" },
          { x: 48, y: 19, width: 13, height: 10, color: "teal" },
          { x: 65, y: 19, width: 13, height: 9, color: "teal" },
          { x: 48, y: 36, width: 13, height: 9, color: "amber" },
          { x: 31, y: 36, width: 12, height: 6, color: "violet" },
          { x: 65, y: 36, width: 13, height: 7, color: "rose" },
          { x: 13, y: 19, width: 13, height: 7, color: "blue" },
          { x: 65, y: 1, width: 13, height: 10, color: "teal" },
          { x: 82, y: 1, width: 12, height: 9, color: "violet" },
          { x: 31, y: 52, width: 13, height: 7, color: "green" },
          { x: 48, y: 52, width: 13, height: 10, color: "green" },
          { x: 66, y: 52, width: 12, height: 6, color: "green" },
          { x: 82, y: 52, width: 13, height: 6, color: "amber" },
          { x: 100, y: 52, width: 12, height: 6, color: "amber" },
          { x: 8, y: 31, width: 18, height: 20, color: "rose" },
          { x: 13, y: 56, width: 12, height: 7, color: "violet" },
          { x: 100, y: 36, width: 12, height: 2, color: "teal" },
        ],
      },
      {
        id: "blog",
        name: "Blog",
        dialect: "MySQL",
        tableCount: 14,
        thumbnailTables: [
          { x: 6, y: 8, width: 14, height: 10, color: "blue" },
          { x: 24, y: 8, width: 13, height: 8, color: "blue" },
          { x: 58, y: 26, width: 14, height: 18, color: "teal" },
          { x: 40, y: 30, width: 13, height: 8, color: "violet" },
          { x: 96, y: 14, width: 12, height: 5, color: "amber" },
          { x: 96, y: 24, width: 14, height: 12, color: "rose" },
          { x: 96, y: 42, width: 13, height: 14, color: "green" },
          { x: 5, y: 22, width: 19, height: 20, color: "rose" },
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

/** Loads what the samples' version pages show (VH-03); undefined in a build without the preview. */
export const loadPreviewVersionPages = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-version-pages.ts")
  : undefined;

/** Loads the documents the samples' docs show (DC-01); undefined in a build without the preview. */
export const loadPreviewDocument = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-document.ts")
  : undefined;
