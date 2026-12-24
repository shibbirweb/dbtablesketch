import { describe, expect, test } from "vitest";

import {
  areSettingsValuesEqual,
  columnTypeParamsProblem,
  columnTypeText,
  columnTypeTextParts,
  takesParams,
  type DiagramSettingsColumnType,
  type DiagramSettingsValues,
} from "./diagram-settings.ts";

const shopSettings: DiagramSettingsValues = {
  name: "Online shop",
  description: "",
  relationshipStyle: "crows_foot",
  defaultTableColor: "auto",
  defaultColumnType: "bigint",
  areCommentsCollapsed: false,
  codeRelationships: "separate",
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
    expect(
      areSettingsValuesEqual(shopSettings, { ...shopSettings, codeRelationships: "in_column" }),
    ).toBe(false);
    expect(areSettingsValuesEqual(shopSettings, { ...shopSettings, autosaveSeconds: 60 })).toBe(
      false,
    );
    const privateSettings: DiagramSettingsValues = { ...shopSettings, visibility: "private" };
    expect(areSettingsValuesEqual(privateSettings, { ...privateSettings })).toBe(true);
    expect(
      areSettingsValuesEqual(privateSettings, { ...privateSettings, visibility: "public" }),
    ).toBe(false);
  });
});

describe("DM-05.4 the Default column type params check", () => {
  const varchar: DiagramSettingsColumnType = {
    name: "varchar",
    defaultParams: "255",
    paramNames: ["length"],
  };
  const decimal: DiagramSettingsColumnType = {
    name: "decimal",
    defaultParams: "10,2",
    paramNames: ["precision", "scale"],
  };
  const lengthMessage = "The length must be a whole number of 1 or more.";
  const precisionMessage = "The precision must be a whole number of 1 or more.";
  const scaleMessage = "The scale must be a whole number from 0 up to the precision.";

  test("DM-05.4 a length must be a whole number of 1 or more", () => {
    expect(columnTypeParamsProblem(varchar, "0")).toBe(lengthMessage);
    expect(columnTypeParamsProblem(varchar, "abc")).toBe(lengthMessage);
    expect(columnTypeParamsProblem(varchar, "100")).toBeNull();
    expect(columnTypeParamsProblem(varchar, " ")).toBeNull();
  });

  test("DM-05.4 a precision must be a whole number of 1 or more", () => {
    expect(columnTypeParamsProblem(decimal, "10, 2")).toBeNull();
    expect(columnTypeParamsProblem(decimal, "0, 0")).toBe(precisionMessage);
  });

  test("DM-05.4 a scale must be a whole number from 0 up to the precision", () => {
    expect(columnTypeParamsProblem(decimal, "10, 12")).toBe(scaleMessage);
    expect(columnTypeParamsProblem(decimal, "10, -1")).toBe(scaleMessage);
    expect(columnTypeParamsProblem(decimal, "10, 0")).toBeNull();
    expect(columnTypeParamsProblem(decimal, "10, 10")).toBeNull();
  });

  test("DB-15.2 a length takes the type's words, in any letter case", () => {
    const nvarchar: DiagramSettingsColumnType = { ...varchar, paramWords: [["max"]] };
    expect(columnTypeParamsProblem(nvarchar, "max")).toBeNull();
    expect(columnTypeParamsProblem(nvarchar, "MAX")).toBeNull();
    expect(columnTypeParamsProblem(nvarchar, "0")).toBe(
      "The length must be a whole number of 1 or more, or max.",
    );
    expect(columnTypeParamsProblem(varchar, "max")).toBe(lengthMessage);
  });

  test("DB-15.2 a precision of 0 is right only where the type takes it", () => {
    const datetime2: DiagramSettingsColumnType = {
      name: "datetime2",
      paramNames: ["precision"],
      takesZeroPrecision: true,
    };
    expect(columnTypeParamsProblem(datetime2, "0")).toBeNull();
    expect(columnTypeParamsProblem(datetime2, "-1")).toBe(
      "The precision must be a whole number of 0 or more.",
    );
    expect(columnTypeParamsProblem({ name: "float", paramNames: ["precision"] }, "0")).toBe(
      precisionMessage,
    );
  });

  test("DB-15.2 the params field shows for every type that takes params, with or without defaults", () => {
    expect(takesParams(varchar)).toBe(true);
    expect(takesParams({ name: "datetime2", paramNames: ["precision"] })).toBe(true);
    expect(takesParams({ name: "varchar", defaultParams: "255" })).toBe(true);
    expect(takesParams({ name: "bigint" })).toBe(false);
    expect(takesParams(undefined)).toBe(false);
  });

  test("DM-05.4 no more params than the type has", () => {
    expect(columnTypeParamsProblem(decimal, "10, 2, 3")).toBe("decimal takes at most 2 params.");
    expect(columnTypeParamsProblem(varchar, "10, 2")).toBe("varchar takes at most 1 param.");
    expect(columnTypeParamsProblem({ name: "bigint" }, "5")).toBe("bigint takes no params.");
  });

  test("DM-05.4 a custom type and an enum or set type are not checked", () => {
    expect(columnTypeParamsProblem(undefined, "0")).toBeNull();
    expect(columnTypeParamsProblem({ name: "enum", takesValues: true }, "'a', 'b'")).toBeNull();
  });

  test("DM-05.4 a preview type with only default params gets precision and scale", () => {
    const previewDecimal: DiagramSettingsColumnType = { name: "decimal", defaultParams: "10,2" };
    expect(columnTypeParamsProblem(previewDecimal, "10, 2")).toBeNull();
    expect(columnTypeParamsProblem(previewDecimal, "10, 12")).toBe(scaleMessage);
    expect(columnTypeParamsProblem({ name: "varchar", defaultParams: "255" }, "0")).toBe(
      lengthMessage,
    );
  });
});
