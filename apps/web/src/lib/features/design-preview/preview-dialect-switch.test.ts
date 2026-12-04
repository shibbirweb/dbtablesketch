// The design preview's dialect switch converts its samples as the core's `dialect.change` does
// (DB-14.1), and lists the same columns without an exact match (DB-14.2): both editors open the
// same sample, so a switch must give the same types, defaults and report on both pages.
import type { Column, Diagram, Dialect, RequestResult } from "@dbtablesketch/core-protocol";
import { decodeDocument } from "@dbtablesketch/core-protocol/conformance";
import { afterEach, describe, expect, test } from "vitest";

import blogFixtureText from "../../../../tests/design-parity/fixtures/blog.dbts.json?raw";
import onlineShopFixtureText from "../../../../tests/design-parity/fixtures/online-shop.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { convertedType, type PreviewDialect } from "./preview-dialects.ts";
import { diagramIssues } from "./preview-issues.ts";
import { previewSampleFor } from "./preview-samples.ts";

const fixtureTexts: Record<string, string> = {
  "online-shop": onlineShopFixtureText,
  blog: blogFixtureText,
};

/** A column's type as the preview writes it: an enum's name, or the text with its params. */
function typeTextOf(column: Column, document: Diagram): string {
  if ("enum_id" in column.type) {
    const enumId = column.type.enum_id;
    return document.schema.enums.find((namedEnum) => namedEnum.id === enumId)?.name ?? "";
  }
  const params = column.type.params.length > 0 ? `(${column.type.params.join(",")})` : "";
  return `${column.type.name}${params}${"[]".repeat(column.type.array_dims)}`;
}

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

/**
 * Switches the sample's fixture in the core (a real worker), once per dialect, and returns its
 * columns and the last report.
 */
async function switchInCore(sampleId: string, dialects: Dialect[]) {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(new TextEncoder().encode(fixtureTexts[sampleId]).buffer as ArrayBuffer);
  let applied: RequestResult<"apply"> | undefined;
  for (const dialect of dialects) {
    applied = await session.apply("Switch", [{ op: "dialect.change", dialect }]);
  }
  const document: Diagram = decodeDocument(await session.serialize());
  const columns = document.schema.tables.flatMap((table) =>
    table.columns.map((column) => ({
      column: `${table.name}.${column.name}`,
      type: typeTextOf(column, document),
      default: column.default?.kind === "expression" ? column.default.value : undefined,
    })),
  );
  const report = (applied?.dialect_change?.columns_without_exact_match ?? []).map(
    (column) =>
      `${column.table_name}.${column.column_name}: ${column.old_type} -> ${column.new_type}`,
  );
  return { columns, report };
}

/** Switches the sample in the preview the same way and returns its columns and last report. */
function switchInPreview(sampleId: string, dialects: PreviewDialect[]) {
  const diagram = new PreviewDiagram(previewSampleFor(sampleId));
  for (const dialect of dialects) {
    diagram.setDialect(dialect);
  }
  const columns = diagram.tables.flatMap((table) =>
    table.columns.map((column) => ({
      column: `${table.name}.${column.name}`,
      type: column.type,
      default: column.defaultValue,
    })),
  );
  const report = (diagram.dialectSwitchReport?.columns ?? []).map(
    (column) => `${column.tableName}.${column.columnName}: ${column.oldType} -> ${column.newType}`,
  );
  return { columns, report, diagram };
}

describe("the preview's switch matches the core's", () => {
  for (const [sampleId, dialects] of [
    ["online-shop", ["mysql"]],
    ["blog", ["postgresql"]],
    ["online-shop", ["mysql", "postgresql"]],
    ["blog", ["postgresql", "mysql"]],
  ] as const) {
    const switches = dialects.join(" then ");
    test(`DB-14.1 the ${sampleId} sample gets the same types and default functions switched to ${switches}`, async () => {
      const core = await switchInCore(sampleId, [...dialects]);
      const preview = switchInPreview(sampleId, [...dialects]);
      expect(preview.columns.map(({ column, type }) => `${column} ${type}`)).toEqual(
        core.columns.map(({ column, type }) => `${column} ${type}`),
      );
      const coreFunctionDefaults = core.columns.filter((column) => column.default !== undefined);
      expect(coreFunctionDefaults.length).toBeGreaterThan(0);
      for (const { column, default: defaultValue } of coreFunctionDefaults) {
        const previewColumn = preview.columns.find((candidate) => candidate.column === column);
        expect(previewColumn?.default, column).toBe(defaultValue);
      }
    });

    test(`DB-14.2 the ${sampleId} sample lists the same columns without an exact match switched to ${switches}`, async () => {
      const core = await switchInCore(sampleId, [...dialects]);
      const preview = switchInPreview(sampleId, [...dialects]);
      expect(core.report.length).toBeGreaterThan(0);
      expect(preview.report).toEqual(core.report);
    });
  }
});

describe("the preview's type conversion", () => {
  test("DB-14.1 MySQL integer display widths and bit, binary and varbinary sizes are dropped, as the core does", () => {
    expect(convertedType("int(11)", "postgresql")).toEqual({ typeText: "integer", isExact: true });
    expect(convertedType("bigint(20)", "postgresql")).toEqual({
      typeText: "bigint",
      isExact: true,
    });
    expect(convertedType("tinyint(4)", "postgresql")).toEqual({
      typeText: "smallint",
      isExact: true,
    });
    expect(convertedType("tinyint(1)", "postgresql")).toEqual({
      typeText: "boolean",
      isExact: false,
    });
    expect(convertedType("bit(1)", "postgresql")).toEqual({ typeText: "boolean", isExact: false });
    expect(convertedType("binary(16)", "postgresql")).toEqual({
      typeText: "bytea",
      isExact: false,
    });
    expect(convertedType("varbinary(255)", "postgresql")).toEqual({
      typeText: "bytea",
      isExact: false,
    });
  });

  test("DB-14.2 nearest types are not exact, renamed equal types are, and unknown types are kept and not exact", () => {
    expect(convertedType("uuid", "mysql")).toEqual({ typeText: "char(36)", isExact: false });
    expect(convertedType("char(36)", "postgresql")).toEqual({ typeText: "uuid", isExact: false });
    expect(convertedType("timestamptz", "mysql")).toEqual({ typeText: "datetime", isExact: false });
    expect(convertedType("timestamp(6)", "mysql")).toEqual({
      typeText: "datetime(6)",
      isExact: true,
    });
    expect(convertedType("varchar(80)", "mysql")).toEqual({
      typeText: "varchar(80)",
      isExact: true,
    });
    expect(convertedType("money", "mysql")).toEqual({ typeText: "decimal(19,2)", isExact: false });
    expect(convertedType("geography", "mysql")).toEqual({ typeText: "geography", isExact: false });
    expect(convertedType("text[]", "mysql")).toEqual({ typeText: "text[]", isExact: false });
  });
});

describe("the preview's Issues after a switch", () => {
  const switchMessages = (diagram: PreviewDiagram) =>
    diagramIssues(diagram)
      .filter((issue) => issue.id.endsWith(":dialect-change"))
      .map((issue) => issue.message);

  test("DB-14.2 the columns are listed first, gone after undo and back after redo", () => {
    const diagram = new PreviewDiagram(previewSampleFor("online-shop"));
    expect(switchMessages(diagram)).toEqual([]);
    diagram.setDialect("mysql");
    const issues = diagramIssues(diagram);
    expect(issues[0]?.message).toBe(
      "users.id changed from uuid to char(36), the nearest MySQL type",
    );
    expect(issues[0]?.tableId).toBe("users");
    expect(switchMessages(diagram)).toHaveLength(40);
    diagram.undo();
    expect(diagram.dialect).toBe("postgresql");
    expect(switchMessages(diagram)).toEqual([]);
    diagram.redo();
    expect(switchMessages(diagram)).toHaveLength(40);
  });
});
