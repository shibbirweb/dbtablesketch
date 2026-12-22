// DB-11.3: a real `mariadb-dump` (`sql/fixtures/mariadb-dump/`, see the README there) is detected
// as MariaDB and imports with MariaDB's own types and defaults. The expected counts were counted
// by hand from the fixture.
import type { Column, Diagram } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import libraryDump from "./sql/fixtures/mariadb-dump/library.sql?raw";
import { detectSqlDialect } from "./sql/sql-importer";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

function columnOf(diagram: Diagram, tableName: string, columnName: string): Column {
  const table = diagram.schema.tables.find((candidate) => candidate.name === tableName)!;
  return table.columns.find((candidate) => candidate.name === columnName)!;
}

describe("mariadb-dump", () => {
  test("DB-11.3 a mariadb-dump imports with its own types and defaults", async () => {
    const client = new CoreClient(inProcessTransport(createTypescriptCore()));
    await client.request("new", { name: "Library", dialect: "mariadb" });
    // The dialect is detected, not chosen or taken from the diagram.
    expect(detectSqlDialect(libraryDump)).toBe("mariadb");
    const parsed = await client.request("import.parse", { bytes: bytesOf(libraryDump) });
    expect(parsed.dialect).toBe("mariadb");
    expect(parsed.stats).toEqual({
      tables: 3,
      columns: 19,
      relationships: 2,
      indexes: 2,
      groups: 0,
      notes: 0,
    });
    expect(parsed.skipped).toEqual([]);
    expect(parsed.warnings.map((warning) => warning.message)).toEqual([
      "Column branches.updated_at: ON UPDATE current_timestamp() is not kept",
    ]);

    await client.request("open", { bytes: bytesOf(libraryDump), name: "library.sql" });
    const diagram = await documentOf(client);
    expect(diagram.dialect).toBe("mariadb");
    expect(columnOf(diagram, "branches", "id")).toMatchObject({
      type: { name: "uuid", params: [] },
      primary_key: true,
      default: { kind: "expression", value: "uuid()" },
    });
    expect(columnOf(diagram, "sign_ins", "ip_address").type).toMatchObject({ name: "inet6" });
    expect(columnOf(diagram, "sign_ins", "proxy_address").type).toMatchObject({ name: "inet4" });
    const issues = await client.request("validate", {});
    expect(
      [...issues.errors, ...issues.warnings].filter((issue) => issue.code === "unknown_type"),
    ).toEqual([]);
    client.close();
  });
});
