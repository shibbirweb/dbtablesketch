// A relationship line in an exported image (RL-13.3), drawn from hand-built render data, so these
// tests need no core. The SVG is read as text.
import type { ColumnRender, RelationshipRender, TableRender } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { tableColorHex } from "../../canvas/table-colors.ts";
import { printColors, type ImageColors } from "./image-colors.ts";
import { relationshipLabelSvg, relationshipSvg } from "./svg-lines.ts";

function columnNamed(id: string): ColumnRender {
  return {
    id,
    name: id,
    type: "int",
    primary_key: id === "id",
    foreign_key: id !== "id",
    unique: false,
    indexed: false,
    nullable: false,
    has_comment: false,
    comment: "",
    enum_values: null,
    auto_increment: false,
    default: null,
    checks: [],
  };
}

function tableAt(id: string, x: number, columnIds: string[]): TableRender {
  return {
    kind: "table",
    id,
    name: id,
    schema_name: null,
    color: null,
    x,
    y: 0,
    w: 200,
    h: 100,
    collapsed: false,
    locked: false,
    column_count: columnIds.length,
    relationship_count: 1,
    has_comment: false,
    comment: "",
    group_id: null,
    columns: columnIds.map(columnNamed),
    indexes: [],
  };
}

/** Two tables side by side: `orders.customer_id` refers to `customers.id`. */
const tablesById = new Map<string, TableRender>([
  ["orders", tableAt("orders", 0, ["id", "customer_id"])],
  ["customers", tableAt("customers", 400, ["id"])],
]);

function relationshipColored(color: string | null): RelationshipRender {
  return {
    kind: "relationship",
    id: "orders.customer_id->customers.id",
    name: null,
    relationship_kind: "many_to_one",
    from: { table_id: "orders", column_id: "customer_id" },
    to: { table_id: "customers", column_id: "id" },
    from_optional: true,
    to_optional: false,
    color,
    bend: null,
    route: null,
    flow_reversed: false,
  };
}

/** A theme's colors as `readImageColors` reads them, with its own teal, distinct from Print's. */
const onlineDocsColors: ImageColors = {
  ...printColors,
  mutedForeground: "#a2a3aa",
  lineMuted: "#a2a3aa",
  tableColors: { ...printColors.tableColors, teal: "#2dd4bf" },
};

const teal = tableColorHex("teal");

function strokesOf(svg: string): string[] {
  return [...svg.matchAll(/stroke="([^"]+)" stroke-opacity="([^"]+)"/g)].map(
    (match) => `${match[1]} ${match[2]}`,
  );
}

function textFillsOf(svg: string): string[] {
  return [...svg.matchAll(/<text [^>]*fill="([^"]+)"(?: fill-opacity="([^"]+)")?/g)].map((match) =>
    match[2] ? `${match[1]} ${match[2]}` : match[1]!,
  );
}

describe("relationshipSvg", () => {
  test("RL-13.3 a teal line draws its path, crow's foot marks and circle in the theme's teal at full strength (Online docs)", () => {
    const svg = relationshipSvg(
      relationshipColored(teal),
      tablesById,
      "crows_foot",
      onlineDocsColors,
    );
    const strokes = strokesOf(svg);
    // The path, the two end marks and the optional end's circle.
    expect(strokes).toHaveLength(4);
    expect(new Set(strokes)).toEqual(new Set(["#2dd4bf 1"]));
    expect(svg).not.toContain(onlineDocsColors.lineMuted);
  });

  test("RL-13.3 a teal line's end labels take the theme's teal (Online docs, Labels notation)", () => {
    const svg = relationshipSvg(relationshipColored(teal), tablesById, "labels", onlineDocsColors);
    expect(strokesOf(svg)).toEqual(["#2dd4bf 1"]);
    expect(textFillsOf(svg)).toEqual(["#2dd4bf 1", "#2dd4bf 1"]);
  });

  test("RL-13.3 Print draws a teal line in the print palette's teal", () => {
    const crowsFoot = relationshipSvg(
      relationshipColored(teal),
      tablesById,
      "crows_foot",
      printColors,
    );
    expect(new Set(strokesOf(crowsFoot))).toEqual(new Set([`${printColors.tableColors.teal} 1`]));
    const labels = relationshipSvg(relationshipColored(teal), tablesById, "labels", printColors);
    expect(textFillsOf(labels)).toEqual([
      `${printColors.tableColors.teal} 1`,
      `${printColors.tableColors.teal} 1`,
    ]);
  });

  test("RL-13.3 a color from elsewhere is drawn as it is", () => {
    const svg = relationshipSvg(
      relationshipColored("#ff00aa"),
      tablesById,
      "crows_foot",
      onlineDocsColors,
    );
    expect(new Set(strokesOf(svg))).toEqual(new Set(["#ff00aa 1"]));
  });

  test("RL-13.3 a line with no color stays muted at 70%", () => {
    const crowsFoot = relationshipSvg(
      relationshipColored(null),
      tablesById,
      "crows_foot",
      onlineDocsColors,
    );
    expect(new Set(strokesOf(crowsFoot))).toEqual(new Set(["#a2a3aa 0.7"]));
    const labels = relationshipSvg(
      relationshipColored(null),
      tablesById,
      "labels",
      onlineDocsColors,
    );
    expect(textFillsOf(labels)).toEqual(["#a2a3aa 0.7", "#a2a3aa 0.7"]);
  });
});

describe("relationshipLabelSvg", () => {
  test("RL-13.3 a colored line's label text takes its color; the box keeps the card and border", () => {
    const svg = relationshipLabelSvg(
      relationshipColored(teal),
      tablesById,
      "places",
      onlineDocsColors,
    );
    expect(textFillsOf(svg)).toEqual(["#2dd4bf"]);
    expect(svg).toContain(`fill="${onlineDocsColors.card}" stroke="${onlineDocsColors.border}"`);
  });

  test("RL-13.3 a line with no color keeps a muted label", () => {
    const svg = relationshipLabelSvg(
      relationshipColored(null),
      tablesById,
      "places",
      onlineDocsColors,
    );
    expect(textFillsOf(svg)).toEqual([onlineDocsColors.mutedForeground]);
  });
});
