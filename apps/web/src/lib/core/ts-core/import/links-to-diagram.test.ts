// An import's foreign keys to tables on the canvas (IM-13). The cases are shared
// (packages/core-protocol/fixtures/import-links/cases.json): each builds a canvas from SQL, imports
// more SQL (or another `format`) into it and lists the log and the relationships after. The Rust core runs the same file
// (crates/dbtablesketch-core/src/import/links_to_diagram_tests.rs), so both cores link the same.
import type { Diagram, Dialect, Id, InputFormat } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import linkCases from "../../../../../../../packages/core-protocol/fixtures/import-links/cases.json";
import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";

type LinkCase = {
  title: string;
  /** The format of the import; SQL when it is left out. */
  format?: string;
  dialect: string;
  canvas: string[];
  import: string[];
  on_conflict: string;
  /** What changes on the canvas between the parse and the apply. */
  between?: { rename?: string[]; delete?: string };
  warnings: { line: number | null; message: string }[];
  /** The relationships `stats` counts. */
  parsed_relationships: number;
  /** Every relationship after the import, in order. */
  relationships: string[];
};

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

/** The diagram without its save time. */
async function contentOf(client: CoreClient) {
  const { schema, layout, settings } = await documentOf(client);
  return { schema, layout, settings };
}

/** A diagram that holds the tables of the SQL. */
async function startCanvas(dialect: string, sql: string[]): Promise<CoreClient> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("new", { name: "Shop", dialect: dialect as Dialect });
  const { import_id } = await parseSql(client, dialect, sql);
  await client.request("import.apply", { import_id, on_conflict: "keep_both" });
  return client;
}

function parseSql(client: CoreClient, dialect: string, sql: string[]) {
  return parseText(client, "sql", dialect, sql);
}

function parseText(client: CoreClient, format: string, dialect: string, lines: string[]) {
  return client.request("import.parse", {
    bytes: bytesOf(lines.join("\n")),
    format: format as InputFormat,
    dialect: dialect as Dialect,
  });
}

/** `orders(user_id) > auth.users(id) many_to_one optional`, then its name and actions if any. */
function describeRelationships(document: Diagram): string[] {
  const { tables, schemas, relationships } = document.schema;
  const endText = (end: { table_id: Id; column_ids: Id[] }) => {
    const table = tables.find((candidate) => candidate.id === end.table_id)!;
    const schemaName = schemas.find((namespace) => namespace.id === table.schema_id)?.name;
    const columnNames = end.column_ids.map(
      (columnId) => table.columns.find((column) => column.id === columnId)!.name,
    );
    return `${schemaName ? `${schemaName}.` : ""}${table.name}(${columnNames.join(", ")})`;
  };
  return relationships.map((relationship) =>
    [
      `${endText(relationship.from)} > ${endText(relationship.to)}`,
      relationship.kind,
      relationship.from_optional ? "optional" : "required",
      ...(relationship.name ? [relationship.name] : []),
      ...(relationship.on_delete ? [relationship.on_delete] : []),
      ...(relationship.on_update ? ["-", relationship.on_update] : []),
    ].join(" "),
  );
}

async function changeCanvas(client: CoreClient, change: NonNullable<LinkCase["between"]>) {
  const { tables } = (await documentOf(client)).schema;
  const idOf = (tableName: string) => tables.find((table) => table.name === tableName)!.id;
  if (change.rename) {
    const [oldName, newName] = change.rename as [string, string];
    await client.request("apply", {
      label: "Rename",
      merge_key: null,
      ops: [{ op: "table.update", id: idOf(oldName), set: { name: newName } }],
    });
  }
  if (change.delete) {
    await client.request("apply", {
      label: "Delete",
      merge_key: null,
      ops: [{ op: "objects.delete", ids: [idOf(change.delete)] }],
    });
  }
}

/** Runs the cases of a criterion: the log, the count and the relationships; then undo and redo. */
async function runCases(everyCase: LinkCase[]) {
  // Only the Rust core reads DBML.
  const cases = everyCase.filter((linkCase) => linkCase.format !== "dbml");
  expect(cases.length).toBeGreaterThan(0);
  for (const linkCase of cases) {
    const client = await startCanvas(linkCase.dialect, linkCase.canvas);
    const { format = "sql", dialect } = linkCase;
    const parsed = await parseText(client, format, dialect, linkCase.import);
    expect(parsed.warnings, linkCase.title).toEqual(linkCase.warnings);
    expect(parsed.stats.relationships, linkCase.title).toBe(linkCase.parsed_relationships);
    if (linkCase.between) {
      await changeCanvas(client, linkCase.between);
    }
    const before = await contentOf(client);
    await client.request("import.apply", {
      import_id: parsed.import_id,
      on_conflict: linkCase.on_conflict as "keep_both" | "override",
    });
    const imported = await contentOf(client);
    expect(describeRelationships(await documentOf(client)), linkCase.title).toEqual(
      linkCase.relationships,
    );
    await client.request("undo", {});
    expect(JSON.stringify(await contentOf(client)), linkCase.title).toBe(JSON.stringify(before));
    await client.request("redo", {});
    expect(JSON.stringify(await contentOf(client)), linkCase.title).toBe(JSON.stringify(imported));
    client.close();
  }
}

describe("foreign keys to tables on the canvas", () => {
  test("IM-13.1 an SQL foreign key to a table that is only on the canvas links to it, and the log says so", async () => {
    await runCases(linkCases["IM-13.1"]);
  });

  test("IM-13.2 a foreign key to a table or column nobody has makes no relationship and is in the log", async () => {
    await runCases(linkCases["IM-13.2"]);
  });

  test("IM-13.3 a foreign key to a table the import has too links to the imported one", async () => {
    await runCases(linkCases["IM-13.3"]);
  });

  test("IM-13.4 undo takes the links with the import and leaves the existing tables as they were", async () => {
    const client = await startCanvas("mysql", ["CREATE TABLE users (id int PRIMARY KEY);"]);
    const before = await contentOf(client);
    const parsed = await parseSql(client, "mysql", [
      "CREATE TABLE orders (id int PRIMARY KEY, user_id int, FOREIGN KEY (user_id) REFERENCES users (id));",
    ]);
    const { created_ids } = await client.request("import.apply", {
      import_id: parsed.import_id,
      on_conflict: "keep_both",
    });
    const imported = await contentOf(client);
    expect(imported.schema.tables[0]).toEqual(before.schema.tables[0]);
    expect(created_ids).toContain(imported.schema.relationships[0]!.id);
    await client.request("undo", {});
    expect(JSON.stringify(await contentOf(client))).toBe(JSON.stringify(before));
    await client.request("redo", {});
    expect(JSON.stringify(await contentOf(client))).toBe(JSON.stringify(imported));
    client.close();
  });

  test("IM-13.2 open of SQL has no canvas, so a foreign key outside the file is a warning", async () => {
    const client = new CoreClient(inProcessTransport(createTypescriptCore()));
    const opened = await client.request("open", {
      bytes: bytesOf("CREATE TABLE orders (id int, user_id int REFERENCES users (id));"),
      format: "sql",
    });
    expect(opened.warnings).toEqual([
      "Line 1: Foreign key on orders refers to table users, which is not defined; it was not imported",
    ]);
    client.close();
  });

  test("IM-13.1 1,000 foreign keys into 1,000 tables on the canvas link quickly", async () => {
    const numbers = Array.from({ length: 1000 }, (_, index) => index);
    const client = await startCanvas(
      "mysql",
      numbers.map((number) => `CREATE TABLE target_${number} (id int PRIMARY KEY);`),
    );
    const parsed = await parseSql(
      client,
      "mysql",
      numbers.map(
        (number) =>
          `CREATE TABLE source_${number} (id int PRIMARY KEY, target_id int, FOREIGN KEY (target_id) REFERENCES target_${number} (id));`,
      ),
    );
    expect(parsed.stats.relationships).toBe(1000);
    const started = performance.now();
    await client.request("import.apply", {
      import_id: parsed.import_id,
      on_conflict: "keep_both",
    });
    expect(performance.now() - started).toBeLessThan(5000);
    expect((await documentOf(client)).schema.relationships).toHaveLength(1000);
    client.close();
  });
});
