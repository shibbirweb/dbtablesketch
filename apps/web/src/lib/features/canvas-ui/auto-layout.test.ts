// Reset all positions (CV-05.2): the shared tidy layout on the design preview's online shop sample.
import { describe, expect, test } from "vitest";

import {
  groupRegion,
  type Rectangle,
  tableHeight,
} from "#lib/features/design-preview/canvas/table-geometry.ts";
import {
  sampleGroups,
  sampleNotes,
  sampleRelationships,
  sampleTables,
  type SampleTable,
} from "#lib/features/design-preview/sample-schema.ts";

import { tidyLayout } from "./auto-layout.ts";

function overlaps(first: Rectangle, second: Rectangle): boolean {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  );
}

function laidOutSample() {
  const tables = sampleTables();
  const relationships = sampleRelationships();
  const groups = sampleGroups();
  const notes = sampleNotes();
  const layout = tidyLayout({
    tables,
    relationships,
    groups,
    notes,
    tableHeight: (table) => tableHeight(table),
    snap: (position) => Math.round(position / 12) * 12,
  });
  const movedTables: SampleTable[] = tables.map((table) => ({
    ...table,
    ...layout.tablePositions.get(table.id),
  }));
  return { movedTables, relationships, groups, notes, layout };
}

function rectangleOf(table: SampleTable): Rectangle {
  return { x: table.x, y: table.y, width: table.width, height: tableHeight(table) };
}

describe("Reset all positions, the tidy layout", () => {
  test("CV-05.2 every table gets a place on the grid and no two tables overlap", () => {
    const { movedTables } = laidOutSample();
    for (const table of movedTables) {
      // Math.abs: a negative position leaves -0.
      expect(Math.abs(table.x % 12)).toBe(0);
      expect(Math.abs(table.y % 12)).toBe(0);
    }
    for (const [index, table] of movedTables.entries()) {
      for (const other of movedTables.slice(index + 1)) {
        expect(
          overlaps(rectangleOf(table), rectangleOf(other)),
          `${table.id} and ${other.id}`,
        ).toBe(false);
      }
    }
  });

  test("CV-05.2 a group's region holds only its own tables, and regions do not overlap", () => {
    const { movedTables, groups } = laidOutSample();
    const regions = groups.flatMap((group) => {
      const region = groupRegion(movedTables.filter((table) => table.groupId === group.id));
      return region ? [{ group, region }] : [];
    });
    for (const { group, region } of regions) {
      for (const table of movedTables.filter((candidate) => candidate.groupId !== group.id)) {
        expect(overlaps(region, rectangleOf(table)), `${table.id} inside ${group.id}`).toBe(false);
      }
    }
    for (const [index, { region }] of regions.entries()) {
      for (const { region: otherRegion } of regions.slice(index + 1)) {
        expect(overlaps(region, otherRegion)).toBe(false);
      }
    }
  });

  test("CV-05.2 a referenced table sits left of the tables that point at it", () => {
    const { movedTables, relationships } = laidOutSample();
    const byId = new Map(movedTables.map((table) => [table.id, table]));
    for (const relationship of relationships) {
      const referencing = byId.get(relationship.fromTableId);
      const referenced = byId.get(relationship.toTableId);
      if (referencing && referenced && referencing.id !== referenced.id) {
        expect(referenced.x, `${referenced.id} left of ${referencing.id}`).toBeLessThan(
          referencing.x,
        );
      }
    }
  });

  test("CV-05.2 notes go under the tables, overlapping none of them", () => {
    const { movedTables, notes, layout } = laidOutSample();
    for (const note of notes) {
      const position = layout.notePositions.get(note.id) ?? { x: 0, y: 0 };
      const noteRectangle = { ...position, width: note.width, height: note.height };
      for (const table of movedTables) {
        expect(overlaps(noteRectangle, rectangleOf(table)), `${note.id} over ${table.id}`).toBe(
          false,
        );
      }
    }
  });
});
