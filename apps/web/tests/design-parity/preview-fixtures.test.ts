// The pixel comparison's fixtures follow the design preview's samples (CV-19.3): a sample that
// changed without `bun tests/design-parity/build-preview-fixtures.ts` fails here, and both files
// open in the core like any saved diagram.
import { readFileSync } from "node:fs";

import { readDiagramFile, writeDiagramFile } from "@dbtablesketch/file-format";
import { describe, expect, test } from "vitest";

import { buildPreviewFixture, previewFixtures, type PreviewSampleId } from "./preview-fixtures.ts";

const sampleIds = Object.keys(previewFixtures) as PreviewSampleId[];

describe("design preview fixtures", () => {
  test.each(sampleIds)("CV-19.3 the %s fixture matches the preview's sample", (sampleId) => {
    const fileText = readFileSync(
      new URL(`./fixtures/${previewFixtures[sampleId].fileName}`, import.meta.url),
      "utf8",
    );
    expect(
      fileText,
      "The preview's sample changed: run bun tests/design-parity/build-preview-fixtures.ts",
    ).toBe(writeDiagramFile(buildPreviewFixture(sampleId)));
    const result = readDiagramFile(fileText);
    expect(result.ok).toBe(true);
  });

  test("CV-19.3 every table, column, line, group and note of the samples is in the fixtures", () => {
    for (const sampleId of sampleIds) {
      const sample = previewFixtures[sampleId].sample();
      const diagram = buildPreviewFixture(sampleId);
      expect(diagram.schema.tables.map((table) => table.id)).toEqual(
        sample.tables.map((table) => table.id),
      );
      for (const table of sample.tables) {
        const fixtureTable = diagram.schema.tables.find((candidate) => candidate.id === table.id);
        expect(fixtureTable?.columns.map((column) => column.name)).toEqual(
          table.columns.map((column) => column.name),
        );
        expect(diagram.layout.tables[table.id]).toEqual({
          x: table.x,
          y: table.y,
          width: table.width,
          collapsed: table.isCollapsed ?? false,
          locked: table.isLocked ?? false,
        });
      }
      expect(diagram.schema.relationships).toHaveLength(sample.relationships.length);
      expect(diagram.schema.groups).toHaveLength(sample.groups.length);
      expect(diagram.schema.notes).toHaveLength(sample.notes.length);
    }
  });

  test("CV-19.3 every hand-shaped line of the samples keeps its route in the fixtures", () => {
    for (const sampleId of sampleIds) {
      const diagram = buildPreviewFixture(sampleId);
      for (const relationship of previewFixtures[sampleId].sample().relationships) {
        const layout = diagram.layout.relationships[relationship.id];
        if (relationship.route) {
          expect(layout?.route).toEqual({
            from_side: relationship.route.fromSide,
            to_side: relationship.route.toSide,
            vertical_xs: relationship.route.verticalXs,
            horizontal_ys: relationship.route.horizontalYs,
          });
          expect(layout?.bend).toBeUndefined();
        } else {
          expect(layout?.route).toBeUndefined();
        }
      }
    }
  });
});
