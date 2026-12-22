// The DBML writer on small schemas, and its text of the Rust core's schema with every branch
// (crates/dbtablesketch-core/src/dbml/every-branch-schema.json). The Rust writer gives the same
// text (`tests.rs` there) and reads it back (`round_trip_tests.rs`, CM-03.3).
// `WRITE_DBML_TEXT=1` rewrites that text from this core.
import { readFileSync, writeFileSync } from "node:fs";

import type { Column, ColumnType, Enum, SchemaSection, Table } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { dbmlExpression, dbmlName, dbmlString } from "./dbml-text";
import { writeDbml } from "./write-dbml";

const dbmlFolder = new URL(
  "../../../../../../../crates/dbtablesketch-core/src/dbml/",
  import.meta.url,
);

function schemaWith(sections: Partial<SchemaSection>): SchemaSection {
  return {
    schemas: [],
    enums: [],
    tables: [],
    relationships: [],
    groups: [],
    notes: [],
    ...sections,
  };
}

const intType: ColumnType = { name: "int", params: [], array_dims: 0 };

function columnWith(fields: Partial<Column>): Column {
  return {
    id: "c-id",
    name: "id",
    type: intType,
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...fields,
  };
}

function tableWith(fields: Partial<Table>): Table {
  return {
    id: "t-items",
    schema_id: null,
    name: "items",
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns: [columnWith({})],
    indexes: [],
    checks: [],
    records: null,
    ...fields,
  };
}

/** The lines of a table between its header and its closing brace. */
function tableLines(fields: Partial<Table>, sections: Partial<SchemaSection> = {}): string[] {
  const written = writeDbml(schemaWith({ ...sections, tables: [tableWith(fields)] }));
  const lines = written.split("\n");
  const header = lines.findIndex((line) => line.startsWith("Table "));
  return lines.slice(header + 1, lines.indexOf("}", header));
}

function writtenType(
  type: ColumnType,
  fields: Partial<Column> = {},
  sections: Partial<SchemaSection> = {},
  schemaId: string | null = null,
): string {
  const columns = [columnWith({ ...fields, type })];
  const [line] = tableLines({ schema_id: schemaId, columns }, sections);
  return line!.replace(/^ {2}id /, "").replace(/ \[not null\]$/, "");
}

test("CM-03.3 the schema with every branch gives the text the Rust core compares with", () => {
  const schema = JSON.parse(
    readFileSync(new URL("every-branch-schema.json", dbmlFolder), "utf8"),
  ) as SchemaSection;
  const textFile = new URL("every-branch-schema.dbml", dbmlFolder);
  const written = writeDbml(schema);
  if (process.env.WRITE_DBML_TEXT === "1") {
    writeFileSync(textFile, written);
  }
  expect(readFileSync(textFile, "utf8")).toBe(written);
});

describe("CM-03.3 texts", () => {
  test.each([
    ["plain", "'plain'"],
    ["it's \\ here", "'it\\'s \\\\ here'"],
    ["\ta\r\0\u0007\u009f", "'\ta\\r\\0\\u0007\\u009f'"],
    ["one\nit's '''two'''", "'''one\nit's \\'\\''two\\'\\'\\''''"],
    ["a\nb'", "'''a\nb\\''''"],
    ["\none\n", "'''\\none\\n'''"],
    ["\n", "'''\\n'''"],
    ["\n\n", "'''\\n\\n'''"],
    ["one\n  ", "'''one\\n  '''"],
    ["  one\n    two\n\n  three", "'''\\u0020 one\n    two\n\n  three'''"],
    ["\tone\n\ttwo", "'''\\tone\n\ttwo'''"],
    ["\n one\n two", "'''\\n one\n two'''"],
    ["  one\ntwo", "'''  one\ntwo'''"],
  ])("%j", (text, written) => {
    expect(dbmlString(text)).toBe(written);
  });

  test("a name stays on one line", () => {
    expect(dbmlName('say "hi"\n\\')).toBe('"say \\"hi\\"\\n\\\\"');
  });

  test.each([
    ["now()", "`now()`"],
    ["`a` > 0", "`\\`a\\` > 0`"],
    ["a \\", "`a \\ `"],
    ["a \\\\", "`a \\\\`"],
    ["a \\` b", "`a \\ \\` b`"],
    ["'\\n'", "`'\\n'`"],
  ])("the expression %j", (expression, written) => {
    expect(dbmlExpression(expression)).toBe(written);
  });
});

describe("CM-03.3 types", () => {
  const named = (name: string, fields: Partial<Extract<ColumnType, { name: string }>> = {}) => ({
    name,
    params: [],
    array_dims: 0,
    ...fields,
  });

  test("unsigned stands inside the quotes", () => {
    expect(writtenType(named("bigint"), { unsigned: true })).toBe('"bigint unsigned"');
    expect(writtenType(named("decimal", { params: [10, 2] }), { unsigned: true })).toBe(
      '"decimal(10, 2) unsigned"',
    );
  });

  test("values with quotes or backslashes need the quoted form", () => {
    expect(writtenType(named("enum", { values: ["a", "b c"] }))).toBe("enum('a', 'b c')");
    expect(writtenType(named("enum", { values: ["it's"] }))).toBe("\"enum('it''s')\"");
    expect(writtenType(named("set", { values: ["\\", '"'] }))).toBe("\"set('\\\\', '\\\"')\"");
  });

  test("a named enum has its schema in front and its array behind", () => {
    const ownEnum: Enum = { id: "e-own", schema_id: null, name: "state", values: [], comment: "" };
    const salesEnum: Enum = {
      ...ownEnum,
      id: "e-sales",
      schema_id: "s-sales",
      name: "order state",
    };
    const sections = {
      schemas: [{ id: "s-sales", name: "sales", comment: "" }],
      enums: [ownEnum, salesEnum],
    };
    expect(writtenType({ enum_id: "e-own", array_dims: 0 }, {}, sections)).toBe("state");
    expect(writtenType({ enum_id: "e-sales", array_dims: 2 }, {}, sections)).toBe(
      'sales."order state"[][]',
    );
    // In a table of the schema `sales` a bare name would mean the enum there.
    const shadowed = { ...sections, enums: [ownEnum, { ...salesEnum, name: "state" }] };
    expect(writtenType({ enum_id: "e-own", array_dims: 0 }, {}, shadowed, "s-sales")).toBe(
      "public.state",
    );
  });
});

describe("CM-03.3 tables", () => {
  test("a check with a name goes from its column to the table's block", () => {
    const checks = [
      { id: "k-1", name: null, expression: "id > 0" },
      { id: "k-2", name: "small", expression: "id < 9" },
    ];
    expect(
      tableLines({
        columns: [columnWith({ checks })],
        checks: [{ id: "k-3", name: null, expression: "true" }],
        comment: "All",
      }),
    ).toEqual([
      "  id int [not null, check: `id > 0`]",
      "",
      "  Checks {",
      "    `id < 9` [name: 'small']",
      "    `true`",
      "  }",
      "",
      "  Note: 'All'",
    ]);
  });

  test("a descending part stands in parentheses, also alone", () => {
    const index = { id: "i-1", name: null, kind: "index", method: null, comment: "" } as const;
    expect(
      tableLines({
        indexes: [
          { ...index, parts: [{ column_id: "c-id", order: "desc" }] },
          { ...index, parts: [{ column_id: "c-id", order: "asc" }] },
          {
            ...index,
            parts: [
              { column_id: "c-id", order: "asc" },
              { expression: "f(`id`)", order: "desc" },
            ],
          },
        ],
      }).slice(3, -1),
    ).toEqual(["    (id [desc])", "    id", "    (id, `f(\\`id\\`)` [desc])"]);
  });

  test("records have a row per line with as many values as columns", () => {
    const records = {
      columns: ["c-id", "c-name"],
      rows: [[1.5, "it's"], [true, null], [{ expression: "now()" }], ["1", "2", "3"]],
    };
    const columns = [columnWith({}), columnWith({ id: "c-name", name: "full name" })];
    expect(tableLines({ columns, records }).slice(3)).toEqual([
      '  Records (id, "full name") {',
      "    1.5, 'it\\'s'",
      "    true, null",
      "    `now()`, null",
      "    '1', '2'",
      "  }",
    ]);
    expect(tableLines({ records: { columns: ["c-id"], rows: [] } }).slice(2)).toEqual([
      "  Records (id) {",
      "  }",
    ]);
    expect(tableLines({ records: { columns: [], rows: [[]] } })).toHaveLength(1);
  });
});

test("CM-03.3 relationships, enums and groups keep their marks and comments", () => {
  const end = { table_id: "t-items", column_ids: ["c-id"] };
  const written = writeDbml(
    schemaWith({
      enums: [{ id: "e-1", schema_id: null, name: "state", values: [], comment: "It's one" }],
      tables: [tableWith({})],
      relationships: [
        {
          id: "r-1",
          name: null,
          kind: "many_to_one",
          from: end,
          to: end,
          from_optional: true,
          to_optional: true,
          on_delete: "cascade",
          on_update: null,
          color: "#ff0000",
          comment: "Parent",
        },
      ],
      groups: [{ id: "g-1", name: "core", color: "#00ff00", comment: "Main" }],
    }),
  );
  expect(written).toContain("Enum state [note: 'It\\'s one'] {\n");
  expect(written).toContain(
    "Ref: items.id ?>? items.id [delete: cascade, color: #ff0000, note: 'Parent']\n",
  );
  expect(written).toContain("TableGroup core [color: #00ff00, note: 'Main'] {\n");
});
