// Identity columns (CO-07): what each operation makes of a column's `auto_increment` and
// `identity`, from the cases both cores share (packages/core-protocol/fixtures/identity-columns/).
// The Rust core's test is crates/dbtablesketch-core/tests/identity_column_fixtures.rs.
import { readFileSync } from "node:fs";

import type { Column, Diagram, Dialect, Operation } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { documentOf, openCore } from "../dialect-conversion/dialect-change-session";
import { columnOf, tableOf, typeOf } from "../export/sqlite-hard-cases";
import { RenderContext, tableRender } from "../render-data";

type CaseColumn = Partial<Column> & Pick<Column, "id" | "name" | "type">;

type IdentityCase = {
  name: string;
  dialect: Dialect;
  columns: CaseColumn[];
  ops: Operation[];
  /** The columns the operations leave; with `error` the operations are refused. */
  after?: CaseColumn[];
  error?: { code: string; message: string };
  /** The old and new type of each column a change of dialect lists. */
  listed?: [string, string][];
};

const identityCases = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../../packages/core-protocol/fixtures/identity-columns/cases.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as IdentityCase[];

const wholeColumn = ({ id, type, ...fields }: CaseColumn): Column => columnOf(id, type, fields);

function diagramWithColumns(dialect: Dialect, columns: Column[]): Diagram {
  const diagram = blogDiagram();
  const table = tableOf("orders", { id: "t-orders", columns });
  const schema = { ...diagram.schema, enums: [], groups: [], tables: [table], relationships: [] };
  return { ...diagram, dialect, schema, layout: { ...diagram.layout, tables: {}, groups: {} } };
}

const criterionOf = ({ ops, error }: IdentityCase) => {
  if (ops.some((operation) => operation.op === "dialect.change")) {
    return "CO-07.6";
  }
  return error ? "CO-07.4" : "CO-07.1";
};

describe("identity columns", () => {
  for (const identityCase of identityCases) {
    test(`${criterionOf(identityCase)} ${identityCase.name}`, async () => {
      const { dialect, columns, ops, after, error, listed } = identityCase;
      const client = await openCore(diagramWithColumns(dialect, columns.map(wholeColumn)));
      const before = await documentOf(client);
      const applying = client.request("apply", { label: "Edit", merge_key: null, ops });
      if (error) {
        await expect(applying).rejects.toMatchObject(error);
        expect((await documentOf(client)).schema).toEqual(before.schema);
        client.close();
        return;
      }
      const applied = await applying;
      const changed = (await documentOf(client)).schema.tables[0]!.columns;
      expect(changed).toEqual(after!.map(wholeColumn));
      expect(
        applied.dialect_change?.columns_without_exact_match.map((column) => [
          column.old_type,
          column.new_type,
        ]),
      ).toEqual(listed);
      await client.request("undo", {});
      expect((await documentOf(client)).schema).toEqual(before.schema);
      client.close();
    });
  }

  test("CO-07.1 a table that is added or pasted gets both fields, and keeps two identities", async () => {
    const client = await openCore(diagramWithColumns("sqlserver", []));
    const columns = [
      columnOf("orders.id", typeOf("int"), { auto_increment: true }),
      columnOf("orders.number", typeOf("int"), { identity: { seed: 100, increment: 5 } }),
    ];
    await client.request("apply", {
      label: "Add",
      merge_key: null,
      ops: [{ op: "table.add", table: { id: "t-new", name: "invoices", columns } }],
    });
    const copied = await client.request("clipboard.copy", { ids: ["t-new"] });
    await client.request("apply", {
      label: "Paste",
      merge_key: null,
      ops: [{ op: "objects.paste", json: copied.json, position: { x: 0, y: 0 } }],
    });
    const { tables } = (await documentOf(client)).schema;
    client.close();
    for (const table of tables.slice(1)) {
      expect(
        table.columns.map(({ auto_increment, identity }) => ({ auto_increment, identity })),
      ).toEqual([
        { auto_increment: true, identity: { seed: 1, increment: 1 } },
        { auto_increment: true, identity: { seed: 100, increment: 5 } },
      ]);
    }
    expect(tables).toHaveLength(3);
  });

  test("CO-07.3 a file's column with only an identity counts on the canvas of SQL Server alone", () => {
    const identity = { seed: 100, increment: 5 };
    const renderedOn = (dialect: Dialect) => {
      const diagram = diagramWithColumns(dialect, [columnOf("id", typeOf("int"), { identity })]);
      const table = diagram.schema.tables[0]!;
      return tableRender(new RenderContext(diagram), table, "full").columns[0]!;
    };
    expect(renderedOn("sqlserver")).toMatchObject({ auto_increment: true, identity });
    expect(renderedOn("mysql").auto_increment).toBe(false);
    expect(renderedOn("mysql")).not.toHaveProperty("identity");
  });

  test("CO-07.3 a file's column with only auto increment shows the first identity on the canvas", () => {
    const diagram = diagramWithColumns("sqlserver", [
      columnOf("id", typeOf("int"), { auto_increment: true }),
      columnOf("total", typeOf("int")),
    ]);
    const { columns } = tableRender(new RenderContext(diagram), diagram.schema.tables[0]!, "full");
    expect(columns[0]!.identity).toEqual({ seed: 1, increment: 1 });
    expect(columns[1]).not.toHaveProperty("identity");
  });
});
