// The diagrams the design preview lists on the start page. In Phase 1 the list comes from browser
// storage (PG-08); every diagram here opens the same sample schema in the editor.
import type { TableColorName } from "#lib/features/design-preview/sample-schema.ts";

export type SampleDiagramSummary = {
  id: string;
  name: string;
  dialect: string;
  tableCount: number;
  editedWhen: string;
  /** Small table outlines for the card's preview, in a 120 by 64 box. */
  thumbnailTables: { x: number; y: number; width: number; height: number; color: TableColorName }[];
};

export const sampleDiagrams: SampleDiagramSummary[] = [
  {
    id: "online-shop",
    name: "Online shop",
    dialect: "PostgreSQL",
    tableCount: 6,
    editedWhen: "2 min ago",
    thumbnailTables: [
      { x: 6, y: 8, width: 30, height: 24, color: "blue" },
      { x: 46, y: 6, width: 30, height: 28, color: "teal" },
      { x: 86, y: 12, width: 28, height: 24, color: "teal" },
      { x: 48, y: 40, width: 28, height: 20, color: "amber" },
      { x: 8, y: 42, width: 26, height: 16, color: "violet" },
    ],
  },
  {
    id: "blog",
    name: "Blog",
    dialect: "MySQL",
    tableCount: 4,
    editedWhen: "yesterday",
    thumbnailTables: [
      { x: 10, y: 10, width: 32, height: 26, color: "green" },
      { x: 56, y: 6, width: 32, height: 30, color: "blue" },
      { x: 60, y: 42, width: 28, height: 16, color: "rose" },
      { x: 14, y: 44, width: 28, height: 14, color: "amber" },
    ],
  },
  {
    id: "support-desk",
    name: "Support desk",
    dialect: "SQLite",
    tableCount: 5,
    editedWhen: "3 days ago",
    thumbnailTables: [
      { x: 6, y: 6, width: 30, height: 22, color: "violet" },
      { x: 46, y: 10, width: 30, height: 26, color: "teal" },
      { x: 86, y: 6, width: 28, height: 20, color: "blue" },
      { x: 24, y: 38, width: 30, height: 20, color: "rose" },
      { x: 70, y: 36, width: 30, height: 22, color: "green" },
    ],
  },
];

export function sampleDiagramName(diagramId: string): string | undefined {
  return sampleDiagrams.find((diagram) => diagram.id === diagramId)?.name;
}
