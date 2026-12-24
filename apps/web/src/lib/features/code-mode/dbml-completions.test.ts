// What the code editor offers at the cursor, `|` in each text (CM-06.2).
import { CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import { describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";

import { dbmlCompletionSource, type OfferedType } from "./dbml-completions.ts";
import { dbml } from "./dbml-language.ts";
import { offeredTypes } from "./offered-types.ts";

const shop = `Enum order_status {
  open
}
Enum sales.mood { good }
Table customers as C {
  id int [pk]
  "full name" text
}
Table sales.orders {
  id int [pk]
  customer_id int
}
Table "gift cards" { code text }
`;

const types: OfferedType[] = [
  { name: "int", description: "Whole number", isListed: true },
  { name: "integer", description: "Whole number", isListed: false },
  { name: "text", description: "Text", isListed: true },
  { name: "double precision", description: "Number", isListed: true },
];

async function offeredAt(
  textWithCursor: string,
  { isExplicit = false, loadTypes = async () => types as readonly OfferedType[] } = {},
): Promise<{ labels: string[]; choose: (label: string) => string }> {
  const position = textWithCursor.indexOf("|");
  const doc = textWithCursor.slice(0, position) + textWithCursor.slice(position + 1);
  const state = EditorState.create({ doc, extensions: [dbml()] });
  const context = new CompletionContext(state, position, isExplicit);
  const result = (await dbmlCompletionSource(loadTypes)(context)) as CompletionResult | null;
  return {
    labels: result?.options.map(({ label }) => label) ?? [],
    choose: (chosen) => {
      const option = result!.options.find(({ label }) => label === chosen)!;
      return (
        doc.slice(0, result!.from) +
        ((option.apply as string) ?? option.label) +
        doc.slice(position)
      );
    },
  };
}

const labelsAt = async (text: string, options = {}) => (await offeredAt(text, options)).labels;
const tableLabels = ["customers", "C", "sales.orders", "gift cards"];

describe("autocomplete in the code editor", () => {
  test("CM-06.2 the keywords of blocks at the start of a line", async () => {
    expect(await labelsAt(`${shop}T|`)).toEqual(["Table", "TableGroup", "Note", "Project"]);
    expect(await labelsAt(`re|\n${shop}`)).toEqual(["Ref", "Records"]);
    const all = await labelsAt(`${shop}|`, { isExplicit: true });
    expect(all).toEqual(["Table", "Ref", "Enum", "TableGroup", "Note", "Records", "Project"]);
    expect((await offeredAt("Tab|")).choose("Table")).toBe("Table ");
    // Nothing by itself on an empty line, behind a whole keyword and behind a block's name.
    for (const text of [`${shop}|`, "Table|", "Table us|"]) {
      expect(await labelsAt(text), text).toEqual([]);
    }
  });

  test("CM-06.2 the settings of what they stand on", async () => {
    const columnSettings = [
      "pk",
      "not null",
      "null",
      "unique",
      "increment",
      "default",
      "check",
      "ref",
      "note",
    ];
    expect(await labelsAt("Table a {\n  id int [|]\n}")).toEqual(columnSettings);
    expect(await labelsAt("Table a {\n  id int [|\n  name text\n}")).toEqual(columnSettings);
    expect(await labelsAt("Table a {\n  id int [note: 'a, b [', n|]\n}")).toEqual([
      "not null",
      "null",
      "note",
      "unique",
      "increment",
    ]);
    expect((await offeredAt("Table a {\n  id int [pk, not n|]\n}")).choose("not null")).toBe(
      "Table a {\n  id int [pk, not null]\n}",
    );
    expect((await offeredAt("Table a {\n  id int [pk, ch|]\n}")).choose("check")).toBe(
      "Table a {\n  id int [pk, check: ]\n}",
    );
    expect(await labelsAt("Table a [|] {\n}")).toEqual(["headercolor", "note"]);
    expect(await labelsAt("Table a {\n  indexes {\n    id [|]\n  }\n}")).toEqual([
      "pk",
      "unique",
      "name",
      "type",
      "note",
    ]);
    expect(await labelsAt("Enum a {\n  b [|]\n}")).toEqual(["note"]);
    expect(await labelsAt("Ref: a.b > c.d [|]")).toEqual(["delete", "update", "color"]);
    expect(await labelsAt("Ref: a.b > c.d [delete: set|]")).toEqual(["set null", "set default"]);
  });

  test("CM-06.2 tables in a relationship, and the table's columns after its dot", async () => {
    expect(await labelsAt(`${shop}Ref: |`)).toEqual(tableLabels);
    expect(await labelsAt(`${shop}Ref name [color: #fff]: |`)).toEqual(tableLabels);
    expect(await labelsAt(`${shop}Ref: customers.id < |`)).toEqual(tableLabels);
    expect(await labelsAt(`${shop}Ref {\n  |\n}`, { isExplicit: true })).toEqual(tableLabels);
    expect(await labelsAt(`${shop}Table b {\n  c int [ref: > |]\n}`)).toEqual([
      ...tableLabels,
      "b",
    ]);
    expect(await labelsAt(`${shop}Table b {\n  c int [pk, ref: > sales.orders.|]\n}`)).toEqual([
      "id",
      "customer_id",
    ]);
    expect(await labelsAt(`${shop}Ref: C.|`)).toEqual(["id", "full name"]);
    expect(await labelsAt(`${shop}Ref: sales.|`)).toEqual(["orders"]);
    expect(await labelsAt(`${shop}Ref: customers.(id, |`)).toEqual(["id", "full name"]);
    expect(await labelsAt(`${shop}TableGroup a {\n  cust|\n}`)).toEqual(["customers"]);
    // Behind a side comes a sign, which is not a name.
    expect(await labelsAt(`${shop}Ref: customers.id |`)).toEqual([]);
  });

  test("CM-06.2 a name that needs quotes gets them, once", async () => {
    const table = await offeredAt(`${shop}Ref: gi|`);
    expect(table.choose("gift cards")).toBe(`${shop}Ref: "gift cards"`);
    const column = await offeredAt(`${shop}Ref: customers."fu|`);
    expect(column.labels).toEqual(["full name"]);
    expect(column.choose("full name")).toBe(`${shop}Ref: customers."full name"`);
    const type = await offeredAt("Table a {\n  b dou|\n}");
    expect(type.choose("double precision")).toBe('Table a {\n  b "double precision"\n}');
  });

  test("CM-06.2 types and enums in a column's type place", async () => {
    const enums = ["order_status", "sales.mood"];
    const listed = [...enums, "int", "text", "double precision"];
    expect(await labelsAt(`${shop}Table a {\n  b |\n}`)).toEqual(listed);
    expect(await labelsAt(`${shop}Table a {\n  "b c" in|\n}`)).toEqual(["int", "integer"]);
    expect(await labelsAt(`${shop}Table a {\n  b sales.m|\n}`)).toEqual(["sales.mood"]);
    // A whole type leaves Enter alone, and so does a column's name.
    expect(await labelsAt(`${shop}Table a {\n  b int|\n}`)).toEqual([]);
    expect(await labelsAt(`${shop}Table a {\n  no|\n}`)).toEqual([]);
    expect(await labelsAt(`${shop}Table a {\n  no|\n}`, { isExplicit: true })).toEqual(["Note"]);
  });

  test("CM-06.2 the types are those of the diagram's dialect in the core's catalog", async () => {
    const client = startCoreWorker();
    const loadTypes = async () =>
      offeredTypes(await client.request("catalog.get", { dialect: "postgresql" }));
    expect(await labelsAt("Table a {\n  b jso|\n}", { loadTypes })).toEqual([
      "jsonb",
      "json",
      "jsonpath",
    ]);
    client.close();
  }, 60_000);

  test("CM-06.2 a mistake elsewhere takes nothing away, and texts and comments are left alone", async () => {
    const broken = `Tabel x {\n  id int\n}\n${shop}Ref: nobody >\n`;
    expect(await labelsAt(`${broken}Ref: cus|\nTable open {\n  id`)).toEqual(["customers"]);
    expect(await labelsAt(`${broken}Table b {\n  c te|`)).toEqual(["text", "integer"]);
    for (const text of [
      "// Tab|",
      "Table a {\n  b int // te|\n}",
      "Table a {\n  b int [note: 'p|']\n}",
      "Note a {\n  'Tab|'\n}",
    ]) {
      expect(await labelsAt(text, { isExplicit: true }), text).toEqual([]);
    }
  });
});
