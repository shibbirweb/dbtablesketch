// The `draft.yaml` of a whole diagram (EX-04.1, EX-04.4, EX-04.6): the shared golden files both cores
// must match, its models, their order, the comments and the scope.
// `WRITE_EXPORT_FILES_FIXTURES=1` rewrites the golden files and the diagram of the hard cases.
import { readFileSync } from "node:fs";

import type { Diagram, Scope } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { checkExportFilesFixture } from "../export-files-fixtures";
import { scopedDocument } from "../export-scope";
import type { Exporter } from "../exporter";
import { laravelDialectFor } from "../laravel/laravel-column-types";
import { laravelHardCaseDialects, laravelHardCases } from "../laravel/laravel-hard-cases";
import { columnOf, indexOf, tableOf, typeOf } from "../sqlite-hard-cases";
import { tablesByDependency } from "../table-order";
import { blueprintDraft, blueprintExporter } from "./blueprint-exporter";
import { blueprintHardCases, sqlserverBlueprintHardCases } from "./blueprint-hard-cases";

function onlineShop(dialect: string): Diagram {
  const file = new URL(
    `../../../../../../../../packages/core-protocol/fixtures/online-shop/${dialect}.dbts.json`,
    import.meta.url,
  );
  return JSON.parse(readFileSync(file, "utf8")) as Diagram;
}

const written = (document: Diagram, scope: Scope = "all"): ReturnType<Exporter["write"]> =>
  blueprintExporter.write({
    document: scopedDocument(document, scope),
    wholeDocument: document,
    options: {},
    exportedAt: 0,
  });

const twoTables: Scope = { ids: ["orders", "order_items"] };

const goldenCases: { name: string; document: Diagram; scope: Scope }[] = [
  ...laravelHardCaseDialects.flatMap((dialect) => [
    { name: `online-shop-${dialect}`, document: onlineShop(dialect), scope: "all" as const },
    {
      name: `laravel-hard-cases-${dialect}`,
      document: laravelHardCases(dialect),
      scope: "all" as const,
    },
  ]),
  { name: "hard-cases-sqlserver", document: sqlserverBlueprintHardCases(), scope: "all" },
  { name: "hard-cases-postgresql", document: blueprintHardCases(), scope: "all" },
  { name: "two-tables-postgresql", document: onlineShop("postgresql"), scope: twoTables },
];

for (const { name, document, scope } of goldenCases) {
  test(`EX-04.4 the draft of ${name} is the shared golden file`, () => {
    checkExportFilesFixture(`blueprint-${name}.json`, written(document, scope));
  });
}

test("EX-04.4 the diagram file of the hard cases is the hard cases", () => {
  checkExportFilesFixture(
    "diagrams/blueprint-hard-cases-postgresql.dbts.json",
    blueprintHardCases(),
  );
  checkExportFilesFixture(
    "diagrams/blueprint-hard-cases-sqlserver.dbts.json",
    sqlserverBlueprintHardCases(),
  );
});

const modelNames = (text: string): string[] =>
  [...text.matchAll(/^ {2}(\w+):$/gm)].map(([, name = ""]) => name);

test("EX-04.1 draft.yaml has a model per table, each after the tables it references", () => {
  const document = onlineShop("postgresql");
  const { filename, mime, content } = written(document);
  expect([filename, mime]).toEqual(["draft.yaml", "application/yaml"]);
  const text = String(content);
  expect(text).toContain("\n\nmodels:\n  User:\n    id: uuid primary\n");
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
  expect(omissions.map(({ subject }) => subject)).toContain(empty[0]!.name);
});

test("EX-04.1 a diagram without tables is a draft without models", () => {
  const document = onlineShop("mysql");
  const schema = { ...document.schema, tables: [], relationships: [] };
  expect(written({ ...document, schema }).content).toBe(
    "# Online shop\n# Laravel Blueprint draft for MySQL, exported from DBTableSketch\n\nmodels: {}\n",
  );
});

/** The lines of the comments that begin with the subject. */
const commentsOf = (text: string, subject: string): string[] =>
  text.split("\n").filter((line) => line.startsWith(`# ${subject}: `));

test("EX-04.6 a relationship that leaves the scope is in neither model, and its column stays", () => {
  const text = String(written(onlineShop("postgresql"), twoTables).content);
  expect(modelNames(text)).toEqual(["Order", "OrderItem"]);
  expect(text).toContain("\n    user_id: uuid\n");
  expect(text).toContain("\n    order_id: uuid foreign:orders.id onDelete:cascade\n");
  expect(text).toContain("\n      hasMany: OrderItem\n");
  expect(text).toContain("\n      belongsTo: Order\n");
  expect(commentsOf(text, "orders")).toEqual([
    "# orders: The foreign key (user_id) to users (id) is left out, since users is not in this export",
  ]);
});

test("EX-04.1 SQLite's tables without columns are left out, which its migrations cannot make", () => {
  const text = String(written(onlineShop("sqlite")).content);
  expect(modelNames(text)).not.toContain("ArchivedOrder");
  expect(commentsOf(text, "archived_orders")).toHaveLength(1);
});

/** The draft of one table in a dialect, with the table's settings. */
function draftOf(dialect: Diagram["dialect"], settings: Parameters<typeof tableOf>[1]): string {
  const document = onlineShop("mysql");
  const schema = { ...document.schema, tables: [tableOf("notes", settings)], relationships: [] };
  return String(written({ ...document, dialect, schema }).content);
}

test("EX-04.4 no text of a person ends the line of its comment", () => {
  const text = draftOf("mysql", {
    name: "no\ntes",
    comment: "one\r\nmodels:\u0085 two",
    columns: [columnOf("notes.id", typeOf("int"))],
    checks: [{ id: "k", name: "a\nb", expression: "id > 0\nmodels: {}" }],
  });
  const [comments = "", models = ""] = text.split("\n\n");
  expect(comments.split("\n").every((line) => line.startsWith("#"))).toBe(true);
  expect(models.match(/^models:/gm)).toHaveLength(1);
  expect(comments).toContain("# no tes: The check a b (id > 0 models: {}) is left out");
});

test("EX-04.4 an index the database refuses without its length or by its long name is left out", () => {
  const longName = "a_column_whose_name_is_long_enough_for_the_limit_of_the_database";
  const text = draftOf("mysql", {
    columns: [
      columnOf("notes.body", typeOf("text")),
      columnOf("notes.title", typeOf("varchar", [200])),
      columnOf("notes.long", typeOf("int"), { name: longName, unique: true }),
    ],
    indexes: [
      indexOf("i-body", {
        parts: [{ column_id: "notes.body", order: "asc", length: 20 }],
      }),
      indexOf("i-title", {
        parts: [{ column_id: "notes.title", order: "desc", length: 20 }],
      }),
      indexOf("i-long", { parts: [{ column_id: "notes.long", order: "asc" }] }),
    ],
  });
  expect(text).toContain("\n    indexes:\n      - index: title\n");
  expect(text).toContain(`\n    ${longName}: integer\n`);
  expect(commentsOf(text, "notes")).toEqual([
    `# notes: ${longName} is not unique, since the name Laravel gives it is too long for MySQL`,
    "# notes: The index (body) is left out, since MySQL needs a length for body",
    "# notes: The index (title) loses its order, length, since a draft cannot say that",
    `# notes: The index (${longName}) is left out, since the name Laravel gives it is too long for MySQL`,
  ]);
});
