// The shared auto layout cases (packages/core-protocol/fixtures/auto-layout/): for each document,
// view and snap step, the operations `autoLayoutOperations` gives for Reset all positions
// (`layout.auto`, CV-05.2). The Rust core's test (crates/dbtablesketch-core/tests/auto_layout_fixtures.rs)
// lays the same documents out and compares its operations with these files, positions within 1
// pixel (CR-03.10). `WRITE_AUTO_LAYOUT_FIXTURES=1` rewrites the files from this core.
import { readFileSync, writeFileSync } from "node:fs";

import type {
  Column,
  Diagram,
  Group,
  Layout,
  Note,
  Operation,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { buildPreviewFixture } from "../../../../tests/design-parity/preview-fixtures.ts";
import { autoLayoutOperations } from "./auto-layout";

const repositoryRoot = new URL("../../../../../../", import.meta.url);
const autoLayoutFolder = new URL("packages/core-protocol/fixtures/auto-layout/", repositoryRoot);
const diagramFixtureFolder = new URL("packages/file-format/fixtures/valid/", repositoryRoot);

const isWritingFixtures = process.env.WRITE_AUTO_LAYOUT_FIXTURES === "1";

type AutoLayoutCase = {
  name: string;
  document: Diagram;
  showComments: boolean;
  snapStep: number | null;
};

function diagramFixture(fileName: string): Diagram {
  return JSON.parse(readFileSync(new URL(fileName, diagramFixtureFolder), "utf8")) as Diagram;
}

/** The online shop with one more line bent, so both bends and routes are reset. */
function onlineShopWithBend(): Diagram {
  const document = buildPreviewFixture("online-shop");
  document.layout.relationships["orders.user_id->users.id"] = { bend: { dx: 0, dy: 40 } };
  return document;
}

function onlineShopWithLockedTables(): Diagram {
  const document = buildPreviewFixture("online-shop");
  for (const tableId of ["users", "orders"]) {
    const entry = document.layout.tables[tableId];
    if (entry) {
      entry.locked = true;
    }
  }
  return document;
}

/** A small seeded random number generator (mulberry32), so the generated cases never change. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function generatedId(kind: number, number: number): string {
  return `00000000-0000-7000-8${kind.toString(16).padStart(3, "0")}-${number.toString(16).padStart(12, "0")}`;
}

type GeneratorOptions = {
  seed: number;
  tableCount: number;
  groupCount: number;
  noteCount: number;
  /** Relationships besides one from each table to an earlier one. */
  extraRelationshipCount: number;
};

/**
 * A diagram with every shape the layout handles: tables at scattered places (halves and negative
 * positions too), some without a layout entry, collapsed, locked, with comments; tables in groups
 * and in a group that does not exist; relationships with cycles and self-references, some bent,
 * shaped by hand or with a reversed flow; notes with and without a layout entry.
 */
function generatedDiagram(options: GeneratorOptions): Diagram {
  const random = seededRandom(options.seed);
  const pick = (count: number) => Math.floor(random() * count);
  const chance = (share: number) => random() < share;
  const place = () => Math.round(random() * 6000 - 1200) / 2;

  const groups: Group[] = [];
  const layout: Layout = { tables: {}, groups: {}, notes: {}, relationships: {} };
  for (let number = 0; number < options.groupCount; number++) {
    const groupId = generatedId(7, number);
    groups.push({ id: groupId, name: `group_${number + 1}`, color: null, comment: "" });
    layout.groups[groupId] = { x: place(), y: place(), width: 400, height: 300, collapsed: false };
  }
  const missingGroupId = generatedId(7, 9999);

  const tables: Table[] = [];
  for (let number = 0; number < options.tableCount; number++) {
    const tableId = generatedId(1, number);
    const columnCount = 1 + pick(6);
    const columns: Column[] = [];
    for (let columnNumber = 0; columnNumber < columnCount; columnNumber++) {
      columns.push({
        id: generatedId(2, number * 10 + columnNumber),
        name: columnNumber === 0 ? "id" : `column_${columnNumber}`,
        type: { name: "bigint", params: [], array_dims: 0 },
        nullable: columnNumber > 0,
        primary_key: columnNumber === 0,
        unique: false,
        auto_increment: false,
        identity: null,
        unsigned: false,
        default: null,
        checks: [],
        comment: chance(0.2) ? `Column ${columnNumber} comment` : "",
      });
    }
    const groupChoice = random();
    const groupId =
      groups.length > 0 && groupChoice < 0.6
        ? (groups[pick(groups.length)]?.id ?? null)
        : groupChoice > 0.97
          ? missingGroupId
          : null;
    tables.push({
      id: tableId,
      schema_id: null,
      name: `table_${String(number + 1).padStart(4, "0")}`,
      alias: null,
      comment: chance(0.3) ? `Table ${number + 1} comment` : "",
      color: null,
      group_id: groupId,
      columns,
      indexes: [],
      checks: [],
      records: null,
    });
    if (!chance(0.05)) {
      layout.tables[tableId] = {
        x: place(),
        y: place(),
        width: chance(0.5) ? 240 : 180 + pick(14) * 10,
        collapsed: chance(0.1),
        locked: chance(0.08),
      };
    }
  }

  const relationships: Relationship[] = [];
  const addRelationship = (fromTable: Table, toTable: Table) => {
    const relationshipId = generatedId(5, relationships.length);
    const fromColumn = fromTable.columns.at(-1) ?? fromTable.columns[0];
    const toColumn = toTable.columns[0];
    if (!fromColumn || !toColumn) {
      return;
    }
    relationships.push({
      id: relationshipId,
      name: null,
      kind: "many_to_one",
      from: { table_id: fromTable.id, column_ids: [fromColumn.id] },
      to: { table_id: toTable.id, column_ids: [toColumn.id] },
      from_optional: true,
      to_optional: false,
      on_delete: null,
      on_update: null,
      color: null,
      comment: "",
    });
    const shape = random();
    if (shape < 0.1) {
      layout.relationships[relationshipId] = { bend: { dx: pick(80) - 40, dy: pick(80) - 40 } };
    } else if (shape < 0.18) {
      layout.relationships[relationshipId] = {
        route: { from_side: "right", to_side: "left", vertical_xs: [place()], horizontal_ys: [] },
      };
    } else if (shape < 0.24) {
      layout.relationships[relationshipId] = { flow_reversed: true };
    }
  };
  for (const [number, table] of tables.entries()) {
    const earlier = tables[pick(number)];
    if (number > 0 && earlier && chance(0.7)) {
      addRelationship(table, earlier);
    }
  }
  for (let count = 0; count < options.extraRelationshipCount; count++) {
    const fromTable = tables[pick(tables.length)];
    // One in ten points at itself; the others anywhere, so cycles form.
    const toTable = chance(0.1) ? fromTable : tables[pick(tables.length)];
    if (fromTable && toTable) {
      addRelationship(fromTable, toTable);
    }
  }

  const notes: Note[] = [];
  for (let number = 0; number < options.noteCount; number++) {
    const noteId = generatedId(6, number);
    notes.push({
      id: noteId,
      name: null,
      content: `Note ${number + 1}`,
      color: "yellow",
      font_size: "m",
      group_id: null,
    });
    if (!chance(0.2)) {
      layout.notes[noteId] = {
        x: place(),
        y: place(),
        width: 160 + pick(10) * 10,
        height: 100 + pick(8) * 10,
      };
    }
  }

  const blog = diagramFixture("blog.dbts.json");
  return {
    ...blog,
    id: generatedId(0, options.seed),
    name: `Generated ${options.tableCount} tables`,
    schema: { schemas: [], enums: [], tables, relationships, groups, notes },
    layout,
  };
}

const autoLayoutCases: AutoLayoutCase[] = [
  {
    name: "empty",
    document: diagramFixture("empty.dbts.json"),
    showComments: false,
    snapStep: null,
  },
  { name: "blog", document: diagramFixture("blog.dbts.json"), showComments: false, snapStep: null },
  {
    name: "every-field",
    document: diagramFixture("every-field.dbts.json"),
    showComments: false,
    snapStep: null,
  },
  {
    name: "every-field-comments-shown-snap-12",
    document: diagramFixture("every-field.dbts.json"),
    showComments: true,
    snapStep: 12,
  },
  {
    name: "online-shop-snap-12",
    document: onlineShopWithBend(),
    showComments: false,
    snapStep: 12,
  },
  {
    name: "online-shop-whole-units",
    document: onlineShopWithBend(),
    showComments: false,
    snapStep: null,
  },
  {
    name: "online-shop-locked-tables",
    document: onlineShopWithLockedTables(),
    showComments: false,
    snapStep: 12,
  },
  {
    name: "generated-cycles-and-self-references",
    document: generatedDiagram({
      seed: 1,
      tableCount: 14,
      groupCount: 0,
      noteCount: 0,
      extraRelationshipCount: 12,
    }),
    showComments: false,
    snapStep: null,
  },
  {
    name: "generated-groups-and-notes-comments-shown",
    document: generatedDiagram({
      seed: 2,
      tableCount: 40,
      groupCount: 4,
      noteCount: 6,
      extraRelationshipCount: 20,
    }),
    showComments: true,
    snapStep: 12,
  },
  {
    name: "generated-groups-and-notes-snap-25",
    document: generatedDiagram({
      seed: 3,
      tableCount: 40,
      groupCount: 5,
      noteCount: 5,
      extraRelationshipCount: 25,
    }),
    showComments: false,
    snapStep: 25,
  },
  {
    // The PF-03.1 size (performance-budgets.json, autoLayout.tableCount); the Rust core times it.
    name: "generated-200-tables",
    document: generatedDiagram({
      seed: 4,
      tableCount: 200,
      groupCount: 8,
      noteCount: 5,
      extraRelationshipCount: 60,
    }),
    showComments: false,
    snapStep: 12,
  },
];

describe("shared auto layout cases", () => {
  for (const autoLayoutCase of autoLayoutCases) {
    test(`CR-03.10 the auto layout file ${autoLayoutCase.name} matches autoLayoutOperations`, () => {
      const operations: Operation[] = autoLayoutOperations(
        autoLayoutCase.document,
        { showComments: autoLayoutCase.showComments },
        autoLayoutCase.snapStep,
      );
      const fixture = {
        document: autoLayoutCase.document,
        view: { show_comments: autoLayoutCase.showComments },
        snap_step: autoLayoutCase.snapStep,
        operations,
      };
      const fixtureText = `${JSON.stringify(fixture, null, 1)}\n`;
      const fixtureFile = new URL(`${autoLayoutCase.name}.json`, autoLayoutFolder);
      if (isWritingFixtures) {
        writeFileSync(fixtureFile, fixtureText);
      }
      expect(readFileSync(fixtureFile, "utf8")).toBe(fixtureText);
    });
  }
});
