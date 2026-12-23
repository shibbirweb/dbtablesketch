// The `draft.yaml` of a whole diagram (EX-04.1, EX-04.2): its models, their order and the file.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import type { Exporter } from "../exporter";
import { laravelDialectFor } from "../laravel/laravel-column-types";
import { tablesByDependency } from "../table-order";
import { blueprintDraft, blueprintExporter } from "./blueprint-exporter";

function onlineShop(dialect: string): Diagram {
  const file = new URL(
    `../../../../../../../../packages/core-protocol/fixtures/online-shop/${dialect}.dbts.json`,
    import.meta.url,
  );
  return JSON.parse(readFileSync(file, "utf8")) as Diagram;
}

const written = (document: Diagram): ReturnType<Exporter["write"]> =>
  blueprintExporter.write({ document, wholeDocument: document, options: {}, exportedAt: 0 });

const modelNames = (text: string): string[] =>
  [...text.matchAll(/^ {2}(\w+):$/gm)].map(([, name = ""]) => name);

test("EX-04.1 draft.yaml has a model per table, each after the tables it references", () => {
  const document = onlineShop("postgresql");
  const { filename, mime, content } = written(document);
  expect([filename, mime]).toEqual(["draft.yaml", "application/yaml"]);
  const text = String(content);
  expect(text.startsWith("models:\n  User:\n    id: uuid primary\n")).toBe(true);
  expect(text.endsWith("\n") && !text.endsWith("\n\n")).toBe(true);
  expect(modelNames(text)).toHaveLength(tablesByDependency(document).tables.length);
  expect(modelNames(text).indexOf("OrderItem")).toBeGreaterThan(modelNames(text).indexOf("Order"));
});

test("EX-04.1 a table without columns is left out where the database takes none, and said", () => {
  const document = onlineShop("mysql");
  const { text, omissions } = blueprintDraft(document, laravelDialectFor("mysql")!);
  const empty = document.schema.tables.filter(({ columns }) => columns.length === 0);
  expect(empty).toHaveLength(1);
  expect(modelNames(text)).toHaveLength(document.schema.tables.length - 1);
  expect(omissions.map(({ table }) => table)).toContain(empty[0]!.name);
});

test("EX-04.1 a diagram without tables is a draft without models, and SQL Server is refused", () => {
  const document = onlineShop("mysql");
  const schema = { ...document.schema, tables: [], relationships: [] };
  expect(written({ ...document, schema }).content).toBe("models: {}\n");
  expect(() => written({ ...document, dialect: "sqlserver" })).toThrow(/not sqlserver/);
});
