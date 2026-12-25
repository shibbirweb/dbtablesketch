import type { CatalogType, Settings, TypeCatalog } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import type { DiagramSettingsValues } from "#lib/features/canvas-ui/diagram-settings.ts";
import { tableColors } from "#lib/features/canvas/table-colors.ts";
import { parseTypeText, typeText } from "#lib/features/tables-panel/column-type-text.ts";

import {
  settingsChangesOf,
  settingsColumnTypesOf,
  settingsOperationsOf,
  settingsValuesOf,
} from "./diagram-settings-values.ts";

/** A few MySQL types as the core's catalog lists them (`catalog.get`). */
function catalogType(
  name: string,
  family: CatalogType["family"],
  defaults: number[],
  supports: CatalogType["supports"] = [],
): CatalogType {
  const paramNames = defaults.length === 1 ? ["length"] : ["precision", "scale"];
  return {
    name,
    aliases: [],
    params: defaults.map((value, index) => ({
      name: paramNames[index] ?? "scale",
      required: false,
      default: value,
    })),
    family,
    supports,
    description: name,
  };
}

const mysqlCatalog: TypeCatalog = {
  dialect: "mysql",
  types: [
    catalogType("bigint", "integer", []),
    catalogType("varchar", "string", [255]),
    catalogType("decimal", "decimal", [10, 2]),
    catalogType("enum", "enum", [], ["values"]),
  ],
  functions: [],
};
const parseType = (text: string) => parseTypeText(text, mysqlCatalog);

const storedSettings: Settings = {
  default_table_color: "auto",
  default_column_type: { name: "bigint", params: [], array_dims: 0 },
  comments_collapsed: false,
  autosave_seconds: 20,
  relationship_style: "labels",
  code_relationships: "separate",
};

const storedValues: DiagramSettingsValues = {
  name: "Blog",
  description: "Posts and authors",
  relationshipStyle: "labels",
  defaultTableColor: "auto",
  defaultColumnType: "bigint",
  areCommentsCollapsed: false,
  codeRelationships: "separate",
  autosaveSeconds: 20,
};

describe("settingsValuesOf", () => {
  test("DM-05.1 reads the document's name, description and settings as the dialog's values", () => {
    expect(
      settingsValuesOf(
        { name: "Blog", description: "Posts and authors", settings: storedSettings },
        (columnType) => typeText(columnType),
      ),
    ).toEqual(storedValues);
  });

  test("DM-05.1 reads a palette hex as its color name and a type with params as text", () => {
    const blue = tableColors.find((color) => color.name === "blue")!;
    const values = settingsValuesOf(
      {
        name: "Blog",
        description: "",
        settings: {
          ...storedSettings,
          default_table_color: blue.hex.toUpperCase(),
          default_column_type: { name: "decimal", params: [10, 2], array_dims: 0 },
          comments_collapsed: true,
          relationship_style: "crows_foot",
          code_relationships: "in_column",
        },
      },
      (columnType) => typeText(columnType),
    );
    expect(values.defaultTableColor).toBe("blue");
    expect(values.defaultColumnType).toBe("decimal(10, 2)");
    expect(values.areCommentsCollapsed).toBe(true);
    expect(values.relationshipStyle).toBe("crows_foot");
    expect(values.codeRelationships).toBe("in_column");
  });

  test("DM-05.1 a color outside the palette reads as Auto and is not written back unchanged", () => {
    const values = settingsValuesOf(
      {
        name: "Blog",
        description: "",
        settings: { ...storedSettings, default_table_color: "#123456" },
      },
      (columnType) => typeText(columnType),
    );
    expect(values.defaultTableColor).toBe("auto");
    const changes = settingsChangesOf(
      values,
      { ...values, areCommentsCollapsed: true },
      parseType,
      false,
    );
    expect(changes.settings).toEqual({ comments_collapsed: true });
  });
});

describe("settingsChangesOf", () => {
  test("DM-05.2 sends only what changed: nothing when nothing did", () => {
    const changes = settingsChangesOf(storedValues, { ...storedValues }, parseType, true);
    expect(changes).toEqual({ settings: {} });
    expect(settingsOperationsOf(changes)).toEqual([]);
  });

  test("DM-05.2 every changed field becomes one diagram.update and one settings.update", () => {
    const changes = settingsChangesOf(
      storedValues,
      {
        name: "  Team blog  ",
        description: "The team's posts",
        relationshipStyle: "crows_foot",
        defaultTableColor: "green",
        defaultColumnType: "varchar(100)",
        areCommentsCollapsed: true,
        codeRelationships: "in_column",
        autosaveSeconds: 60,
      },
      parseType,
      true,
    );
    const green = tableColors.find((color) => color.name === "green")!;
    expect(settingsOperationsOf(changes)).toEqual([
      { op: "diagram.update", set: { name: "Team blog", description: "The team's posts" } },
      {
        op: "settings.update",
        set: {
          relationship_style: "crows_foot",
          default_table_color: green.hex,
          default_column_type: { name: "varchar", params: [100], array_dims: 0 },
          comments_collapsed: true,
          code_relationships: "in_column",
          autosave_seconds: 60,
        },
      },
    ]);
  });

  test("DM-05.2 Auto is stored as auto, and a type the catalog does not know stays custom", () => {
    const changes = settingsChangesOf(
      { ...storedValues, defaultTableColor: "rose" },
      { ...storedValues, defaultTableColor: "auto", defaultColumnType: "geohash(12)" },
      parseType,
      false,
    );
    expect(changes.settings).toEqual({
      default_table_color: "auto",
      default_column_type: { name: "geohash", params: [12], array_dims: 0 },
    });
  });

  test("DM-05.6 autosave is left out outside server mode", () => {
    const changes = settingsChangesOf(
      storedValues,
      { ...storedValues, autosaveSeconds: null },
      parseType,
      false,
    );
    expect(changes.settings).toEqual({});
  });

  test("DM-08.3 a blank name is never sent", () => {
    const changes = settingsChangesOf(
      storedValues,
      { ...storedValues, name: "   " },
      parseType,
      false,
    );
    expect(changes.name).toBeUndefined();
  });
});

describe("settingsColumnTypesOf", () => {
  test("DM-05.1 lists the dialect's types with their default params, without parentheses", () => {
    const columnTypes = settingsColumnTypesOf(mysqlCatalog);
    expect(columnTypes.find((columnType) => columnType.name === "varchar")).toEqual({
      name: "varchar",
      defaultParams: "255",
      paramNames: ["length"],
    });
    expect(columnTypes.find((columnType) => columnType.name === "decimal")).toEqual({
      name: "decimal",
      defaultParams: "10,2",
      paramNames: ["precision", "scale"],
    });
    expect(columnTypes.find((columnType) => columnType.name === "bigint")).toEqual({
      name: "bigint",
    });
    expect(settingsColumnTypesOf(null)).toEqual([]);
  });

  test("DM-05.4 marks enum and set types as taking values, so their params are not checked", () => {
    const columnTypes = settingsColumnTypesOf(mysqlCatalog);
    expect(columnTypes.find((columnType) => columnType.name === "enum")).toEqual({
      name: "enum",
      takesValues: true,
    });
  });
});
