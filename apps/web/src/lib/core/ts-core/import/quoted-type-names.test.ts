// IM-05.1: type names PostgreSQL tells apart by their quotes (#461) are imported, listed and
// exported as they are written. `sql/fixtures/quoted-types/postgresql.sql` has every kind of them;
// AdventureWorks types its columns with domains such as `public."Name"`, beside the built-in `name`.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { columnTypeText } from "../column-type-text";
import { changeDialect } from "../dialect-conversion/dialect-change-session";
import { createTypescriptCore } from "../index";
import quotedTypes from "./sql/fixtures/quoted-types/postgresql.sql?raw";
import adventureworksDump from "./sql/fixtures/real-dumps/adventureworks/postgresql.sql?raw";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function openSql(sql: string): Promise<{ client: CoreClient; document: Diagram }> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: bytesOf(sql), name: "Types" });
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  return { client, document: JSON.parse(new TextDecoder().decode(bytes)) as Diagram };
}

async function exportSql(client: CoreClient): Promise<string> {
  const { bytes } = await client.request("export", { format: "sql", scope: "all", options: {} });
  return new TextDecoder().decode(bytes);
}

/** Each column's type as the canvas shows it, by `schema.table.column`. */
function typesByColumn({ schema }: Diagram): Record<string, string> {
  const schemaNames = new Map(schema.schemas.map(({ id, name }) => [id, name]));
  const enumNames = new Map(schema.enums.map(({ id, name }) => [id, `enum ${name}`]));
  return Object.fromEntries(
    schema.tables.flatMap((table) =>
      table.columns.map((column) => [
        `${schemaNames.get(table.schema_id ?? "") ?? "public"}.${table.name}.${column.name}`,
        columnTypeText(column.type, enumNames),
      ]),
    ),
  );
}

/** A script PostgreSQL's words tell from MySQL's, where `"Name"` could be a text. */
const aliasScript = `CREATE TYPE mood AS ENUM ('calm'); CREATE TABLE people (alias "Name");`;

describe("quoted type names", () => {
  test("IM-05.1 a type name keeps its quotes where PostgreSQL reads another type without them", async () => {
    const { client, document } = await openSql(quotedTypes);
    client.close();
    expect(typesByColumn(document)).toEqual({
      "public.people.id": "integer",
      "public.people.first_name": '"Name"',
      "public.people.last_name": '"Name"',
      "public.people.sales_name": 'sales."Name"',
      "public.people.built_in_name": "name",
      "public.people.nicknames": '"Name"[]',
      "public.people.greeting": '"Say ""hi"" (old)"',
      "public.people.greetings": '"Say ""hi"" (old)"[]',
      "public.people.place": '"position"',
      "public.people.letter": '"char"',
      "public.people.about": "text",
      "public.people.small_number": "int4",
      "public.people.code": "varchar(20)",
      "public.people.today_mood": "enum mood",
      "public.people.weather": "enum Mood",
      "public.people.moods": "enum Mood[]",
      "sales.customers.id": "integer",
      "sales.customers.name": 'sales."Name"',
    });
  });

  for (const { schema, sql, columnCount } of [
    { schema: "the quoted types", sql: quotedTypes, columnCount: 18 },
    { schema: "AdventureWorks", sql: adventureworksDump, columnCount: 456 },
  ]) {
    test(`IM-05.1 EX-02.1 every column of ${schema} has the same type after export and import`, async () => {
      const first = await openSql(sql);
      const second = await openSql(await exportSql(first.client));
      first.client.close();
      second.client.close();
      const types = typesByColumn(first.document);
      expect(Object.keys(types)).toHaveLength(columnCount);
      expect(typesByColumn(second.document)).toEqual(types);
    });
  }

  test("IM-11.2 an imported enum that differs by case from one of the diagram is that one, unless the import has both", async () => {
    const mood = "CREATE TYPE mood AS ENUM ('calm');";
    const capitalMood = `CREATE TYPE "Mood" AS ENUM ('Sunny');`;
    const table = 'CREATE TABLE days (weather "Mood");';
    for (const { importedTypes, enumNames } of [
      { importedTypes: capitalMood, enumNames: ["mood"] },
      { importedTypes: `${mood}${capitalMood}`, enumNames: ["mood", "Mood"] },
    ]) {
      const { client } = await openSql(`${mood} CREATE TABLE people (mood mood);`);
      const parsed = await client.request("import.parse", {
        format: "sql",
        bytes: bytesOf(`${importedTypes}${table}`),
        dialect: "postgresql",
      });
      await client.request("import.apply", {
        import_id: parsed.import_id,
        on_conflict: "keep_both",
      });
      const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
      client.close();
      const { schema } = JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
      expect(schema.enums.map(({ name }) => name)).toEqual(enumNames);
    }
  });

  test("IM-05.1 the Issues panel names the type with its quotes", async () => {
    const { client } = await openSql(aliasScript);
    const issues = await client.request("validate", {});
    client.close();
    const unknownTypes = [...issues.errors, ...issues.warnings].filter(
      ({ code }) => code === "unknown_type",
    );
    expect(unknownTypes).toHaveLength(1);
    expect(unknownTypes[0]!.message).toContain('"Name"');
  });

  test("DB-14.1 a switch to MySQL keeps the name and reports it, as any unknown type", async () => {
    const { client } = await openSql(aliasScript);
    const { dialect_change: report } = await changeDialect(client, "mysql");
    client.close();
    expect(report?.columns_without_exact_match).toMatchObject([
      { old_type: '"Name"', new_type: '"Name"' },
    ]);
  });
});
