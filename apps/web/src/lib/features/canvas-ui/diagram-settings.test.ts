import { describe, expect, test } from "vitest";

import {
  areSettingsValuesEqual,
  columnTypeText,
  columnTypeTextParts,
  type DiagramSettingsValues,
} from "./diagram-settings.ts";

const shopSettings: DiagramSettingsValues = {
  name: "Online shop",
  description: "",
  relationshipStyle: "crows_foot",
  defaultTableColor: "auto",
  defaultColumnType: "bigint",
  areCommentsCollapsed: false,
  autosaveSeconds: null,
};

describe("DM-05.1 the Diagram settings form", () => {
  test("DM-05.1 splits a default column type into its name and params", () => {
    expect(columnTypeTextParts("bigint")).toEqual({ typeName: "bigint", params: "" });
    expect(columnTypeTextParts("decimal(10, 2)")).toEqual({ typeName: "decimal", params: "10, 2" });
    expect(columnTypeTextParts(" double precision ")).toEqual({
      typeName: "double precision",
      params: "",
    });
  });

  test("DM-05.1 joins a type name and its params into one type text", () => {
    expect(columnTypeText("varchar", "100")).toBe("varchar(100)");
    expect(columnTypeText("bigint", " ")).toBe("bigint");
  });

  test("DM-05.1 sees a change in any one field", () => {
    expect(areSettingsValuesEqual(shopSettings, { ...shopSettings })).toBe(true);
    expect(areSettingsValuesEqual(shopSettings, { ...shopSettings, description: "Orders" })).toBe(
      false,
    );
    expect(
      areSettingsValuesEqual(shopSettings, { ...shopSettings, defaultTableColor: "teal" }),
    ).toBe(false);
    expect(
      areSettingsValuesEqual(shopSettings, { ...shopSettings, areCommentsCollapsed: true }),
    ).toBe(false);
    expect(areSettingsValuesEqual(shopSettings, { ...shopSettings, autosaveSeconds: 60 })).toBe(
      false,
    );
  });
});
