// The names and columns of the Laravel Blueprint drafts (EX-04.1, EX-04.2): the shared fixture both
// cores must match. Its columns are the cases of the Laravel migrations, with every type of each
// dialect's catalog, and those of what a draft cannot say. The expected words were read against
// Blueprint 2.13.0 and Laravel 13.49.0, which made the same columns of them as of the migrations.
import { readFileSync } from "node:fs";

import type { Enum, Table } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { checkExportFilesFixture } from "../export-files-fixtures";
import {
  caseDialects,
  tableOf,
  type ColumnCase,
  type LaravelDialectName,
  type StatementCase,
} from "../laravel/laravel-column-cases";
import { laravelDialectFor } from "../laravel/laravel-column-types";
import { columnDefinition, draftColumns, draftValue } from "./blueprint-columns";
import { draftModels, impliedTableName, modelNameOf } from "./model-names";
import { yamlLine, yamlText } from "./yaml-text";

const laravelCases = (
  JSON.parse(
    readFileSync(
      new URL(
        "../../../../../../../../packages/core-protocol/fixtures/export-files/laravel-columns.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ) as { statements: StatementCase[] }
).statements.map(({ name, dialect, columns, enum_values, enum_type_name }) => ({
  name,
  dialect,
  columns,
  ...(enum_values ? { enum_values } : {}),
  ...(enum_type_name ? { enum_type_name } : {}),
}));

const text = (value: string) => ({ kind: "string", value }) as const;
const number = (value: number) => ({ kind: "number", value }) as const;
const boolean = (value: boolean) => ({ kind: "boolean", value }) as const;
const expression = (value: string) => ({ kind: "expression", value }) as const;

const draftCase = (
  name: string,
  dialect: LaravelDialectName,
  column: ColumnCase,
  others: Partial<StatementCase> = {},
): StatementCase => ({ name: `draft, ${dialect}: ${name}`, dialect, columns: [column], ...others });

const textDefault = (name: string, value: string): StatementCase =>
  draftCase(name, "postgresql", { type: { name: "text" }, default: text(value) });
const comment = (name: string, value: string): StatementCase =>
  draftCase(name, "mysql", { type: { name: "int" }, comment: value });
const enumOf = (name: string, values: string[], type = "enum"): StatementCase =>
  draftCase(name, "mysql", { type: { name: type, values } });

const draftCases: StatementCase[] = [
  textDefault("a default of two words", "in transit"),
  textDefault("a default with a colon", "10:30"),
  textDefault("a default with a double quote", 'the "new" one'),
  textDefault("a default with a line break", "one\ntwo"),
  textDefault("a default that reads null", "null"),
  textDefault("a default with a quote at each end", "'quoted'"),
  textDefault("a default with one quote", "it's"),
  textDefault("a default that begins a YAML comment", "a #1"),
  textDefault("a default of other letters", "déjà vu"),
  comment("a comment with a colon", "Status: open or closed"),
  comment("a comment with a double quote", 'The "pen name"'),
  comment("a comment of two lines", "One\r\ntwo"),
  comment("a comment with quotes and a dollar", "It's $5, or 'less'"),
  comment("a comment of one word", "nullable"),
  enumOf("enum values with spaces and digits", ["in transit", "0", "2nd", ""]),
  enumOf("enum values with a comma", ["a,b", "c"]),
  enumOf("enum values with a colon", ["a:b"]),
  enumOf("enum values PHP would fill in", ["$price"]),
  enumOf("enum values JSON would escape", ["a/b"]),
  enumOf("enum values of other letters", ["café"]),
  enumOf("set values", ["a", "b"], "set"),
  enumOf("set values with a space, which keep their quotes", ["a b", "c"], "set"),
  enumOf("a set of only 0, which PHP takes for nothing", ["0"], "set"),
  enumOf(
    "a set too long for a varchar(255)",
    Array.from({ length: 40 }, (_, position) => `the value ${position}`),
    "set",
  ),
  draftCase(
    "enum values a draft cannot say",
    "postgresql",
    { type: { enum_id: "enum", array_dims: 0 }, default: text("a:b") },
    { enum_values: ["a:b"], enum_type_name: "status" },
  ),
  draftCase(
    "enum values a draft cannot say",
    "sqlite",
    { type: { enum_id: "enum", array_dims: 0 } },
    { enum_values: ["it's"] },
  ),
  draftCase("now() is the current time", "postgresql", {
    type: { name: "timestamptz" },
    default: expression("now()"),
  }),
  draftCase("now() without the digits of the column", "mysql", {
    type: { name: "datetime", params: [3] },
    default: expression("NOW()"),
  }),
  draftCase("a text that is a number with a zero in front", "mysql", {
    type: { name: "int" },
    default: text("007"),
  }),
  draftCase("a text that is a number", "mysql", { type: { name: "int" }, default: text("7") }),
  draftCase("a boolean on an integer", "mysql", { type: { name: "int" }, default: boolean(true) }),
  draftCase("a text on a boolean", "postgresql", {
    type: { name: "boolean" },
    default: text("yes"),
  }),
  draftCase("the text true on a boolean", "postgresql", {
    type: { name: "boolean" },
    default: text("true"),
  }),
  draftCase("an unsigned decimal", "mysql", {
    type: { name: "decimal", params: [8, 2] },
    unsigned: true,
  }),
  draftCase("an unsigned double", "mysql", { type: { name: "double" }, unsigned: true }),
  draftCase("a default on a text that stands for another type", "mysql", {
    type: { name: "my type" },
    default: number(1),
  }),
  draftCase("a number on a bit", "mysql", {
    type: { name: "bit", params: [8] },
    default: number(1),
  }),
  draftCase("an array with a default", "postgresql", {
    type: { name: "text", array_dims: 1 },
    default: text("{}"),
  }),
  draftCase("a unique column", "mysql", { type: { name: "int" }, unique: true }),
  draftCase("a key of a text", "mysql", {
    type: { name: "varchar", params: [40] },
    primary_key: true,
    unique: true,
    nullable: true,
  }),
  draftCase("a uuid key id", "postgresql", {
    name: "id",
    type: { name: "uuid" },
    primary_key: true,
  }),
  draftCase("a counting column outside the key", "mysql", {
    type: { name: "int" },
    auto_increment: true,
    unique: true,
  }),
  draftCase("a serial outside the key", "postgresql", { type: { name: "serial" } }),
  draftCase("a text of one letter", "sqlserver", { type: { name: "char" } }),
  draftCase("a text longer than nvarchar takes", "sqlserver", {
    type: { name: "varchar", params: [8000] },
  }),
  draftCase("set values, which no check keeps", "sqlserver", {
    type: { name: "set", values: ["a", "b"] },
  }),
  draftCase("enum values with a quote", "sqlserver", {
    type: { name: "enum", values: ["it's"] },
    default: text("it's"),
  }),
  draftCase("getdate() is the current time", "sqlserver", {
    type: { name: "datetime2" },
    default: expression("GETDATE()"),
  }),
  draftCase("a default of other letters", "sqlserver", {
    type: { name: "nvarchar", params: [20] },
    default: text("café"),
  }),
  draftCase("a comment, which Laravel does not write", "sqlserver", {
    type: { name: "int" },
    comment: "In cents",
  }),
  draftCase("a counter with its own steps", "sqlserver", {
    type: { name: "int" },
    primary_key: true,
    auto_increment: true,
    identity: { seed: 100, increment: 5 },
  }),
  draftCase("a counting decimal", "sqlserver", {
    type: { name: "decimal", params: [9, 0] },
    auto_increment: true,
  }),
  draftCase("a counter outside the key", "sqlserver", {
    type: { name: "int" },
    auto_increment: true,
  }),
];

function writtenCase(statementCase: StatementCase) {
  const table = tableOf(statementCase.columns);
  const namedEnum: Enum | undefined = statementCase.enum_values && {
    id: "enum",
    schema_id: null,
    name: "status",
    values: statementCase.enum_values.map((name) => ({ name, comment: "" })),
    comment: "",
  };
  return {
    ...statementCase,
    ...columnDefinition(table, table.columns[0]!, {
      laravel: laravelDialectFor(statementCase.dialect)!,
      namedEnum,
      enumTypeName: statementCase.enum_type_name,
    }),
  };
}

const timestampPair = (
  type: ColumnCase["type"],
  updatedAt: Partial<ColumnCase> = {},
): ColumnCase[] => [
  { name: "created_at", type, nullable: true },
  { name: "updated_at", type, nullable: true, ...updatedAt },
];
const id: ColumnCase = {
  name: "id",
  type: { name: "bigint" },
  unsigned: true,
  auto_increment: true,
  primary_key: true,
};
const plain = (name: string): ColumnCase => ({ name, type: { name: "integer" } });

type TableCase = {
  name: string;
  dialect: LaravelDialectName;
  has_meta: boolean;
  columns: ColumnCase[];
};
const tableCase = (
  name: string,
  dialect: LaravelDialectName,
  columns: ColumnCase[],
  has_meta = false,
): TableCase => ({ name, dialect, has_meta, columns });

const tableCases: TableCase[] = [
  ...caseDialects.map((dialect) =>
    tableCase(`${dialect}: an id and timestamps`, dialect, [
      id,
      ...timestampPair({
        name: ["sqlite", "sqlserver"].includes(dialect) ? "datetime" : "timestamp",
      }),
      plain("after"),
    ]),
  ),
  tableCase("postgresql: timestamps without digits of a second", "postgresql", [
    id,
    ...timestampPair({ name: "timestamp", params: [0] }),
  ]),
  tableCase("mysql: timestamps of another type", "mysql", timestampPair({ name: "datetime" })),
  tableCase(
    "mysql: timestamps with a default",
    "mysql",
    timestampPair({ name: "timestamp" }, { default: expression("CURRENT_TIMESTAMP") }),
  ),
  tableCase("mysql: only created_at", "mysql", [
    id,
    ...timestampPair({ name: "timestamp" }).slice(0, 1),
  ]),
  tableCase("mysql: an id that is no key", "mysql", [plain("id")]),
  tableCase("postgresql: no columns", "postgresql", []),
  tableCase("mysql: names Blueprint reads as its own", "mysql", [
    plain("meta"),
    plain("timestamps"),
    plain("softdeletes"),
    plain("indexes"),
    plain("indexes_column"),
    plain("Timestamps"),
  ]),
  tableCase("mysql: a column meta next to a meta", "mysql", [plain("meta")], true),
  tableCase("mysql: names Laravel or PHP would split", "mysql", [
    plain("it's"),
    plain("a.b"),
    plain("a->b"),
    plain("a as b"),
    plain("a\\b"),
    plain("*"),
    plain("true"),
    plain("two words"),
  ]),
];

function writtenTable(written: TableCase) {
  const laravel = laravelDialectFor(written.dialect)!;
  const { entries, omissions } = draftColumns(
    tableOf(written.columns),
    written.has_meta,
    laravel,
    () => ({ laravel }),
  );
  const lines = entries.map(({ key, definition }) => yamlLine(2, key, definition));
  return { ...written, lines, omissions };
}

/** Each with the model's name and the table Laravel takes for it, as Laravel's own `Str` gives them. */
const laravelNames: [tableName: string, modelName: string, laravelTable: string][] = [
  ["users", "User", "users"],
  ["orders", "Order", "orders"],
  ["order_items", "OrderItem", "order_items"],
  ["categories", "Category", "categories"],
  ["addresses", "Address", "addresses"],
  ["boxes", "Box", "boxes"],
  ["branches", "Branch", "branches"],
  ["days", "Day", "days"],
  ["movies", "Movie", "movies"],
  ["product_variants", "ProductVariant", "product_variants"],
  ["user", "User", "users"],
  ["UserProfiles", "UserProfile", "user_profiles"],
  ["ORDER_ITEMS", "OrderItem", "order_items"],
  ["invoices", "Invoice", "invoices"],
  ["purchases", "Purchase", "purchases"],
  ["warehouses", "Warehouse", "warehouses"],
  ["statuses", "Status", "statuses"],
  ["people", "Person", "people"],
  ["children", "Child", "children"],
  ["media", "Medium", "media"],
  ["news", "News", "news"],
  ["foods", "Food", "food"],
  ["leaves", "Leaf", "leaves"],
  ["analyses", "Analysis", "analyses"],
  ["photos", "Photo", "photos"],
  ["heroes", "Hero", "heroes"],
  ["matrices", "Matrix", "matrices"],
];

const modelCases = [
  laravelNames.map(([tableName]) => tableName).filter((name) => !/^user$|^ORDER/.test(name)),
  ["user", "users", "Users"],
  ["lists", "classes", "models", "2fa_codes", "2024", "", "---", "élèves", "a.b", "it's", "a_b"],
];

const namedTables = (names: readonly string[]): Table[] =>
  names.map((name) => ({ ...tableOf([]), name }));

describe("the shared fixture", () => {
  test("EX-04.1 EX-04.2 names and columns are the ones both cores write, with every catalog type", () => {
    checkExportFilesFixture("blueprint-columns.json", {
      columns: [...laravelCases, ...draftCases].map(writtenCase),
      tables: tableCases.map(writtenTable),
      models: [
        ...modelCases.map((tables) => ({ schema: null, tables })),
        { schema: "shop", tables: ["orders", "a.b"] },
      ].map(({ schema, tables }) => ({
        schema,
        tables,
        models: [...draftModels(namedTables(tables), () => schema ?? undefined).values()].map(
          ({ name, tableName, namesTable, refusedName }) => ({
            name,
            table: tableName,
            names_table: namesTable,
            refused_name: refusedName,
          }),
        ),
      })),
    });
  });

  test("EX-04.2 every column that is not what the diagram has says so", () => {
    for (const { name, definition, omissions } of draftCases.map(writtenCase)) {
      expect(definition, name).not.toBe("");
      expect(
        omissions.every((omission) => !/[\r\n]/.test(omission)),
        name,
      ).toBe(true);
    }
  });
});

describe("the names", () => {
  test("EX-04.1 a model is Laravel's name for a table, and a plural is Laravel's or not known", () => {
    for (const [tableName, modelName, laravelTable] of laravelNames) {
      expect(modelNameOf(tableName)).toBe(modelName);
      expect([laravelTable, null]).toContain(impliedTableName(modelName));
    }
    expect(["User", "OrderItem", "Category", "Address", "Movie"].map(impliedTableName)).toEqual([
      "users",
      "order_items",
      "categories",
      "addresses",
      "movies",
    ]);
  });

  test("EX-04.1 no two tables have one model, and a name PHP keeps for itself has a word in front", () => {
    const names = [...draftModels(namedTables(["users", "user", "lists", "2fa"]), () => undefined)];
    expect(names.map(([, { name, namesTable }]) => [name, namesTable])).toEqual([
      ["User", false],
      ["User2", true],
      ["TableList", true],
      ["Table2fa", true],
    ]);
  });
});

describe("the YAML", () => {
  test("EX-04.2 a text YAML would read as something else is quoted", () => {
    for (const plainText of ["string:40 nullable", 'string default:"it\'s"', "shop.orders", "id"]) {
      expect(yamlText(plainText)).toBe(plainText);
    }
    for (const read of ["yes", "Null", "1.0", "*a", "a: b", "a #b", "a:", "", "~", "- a", "é"]) {
      expect(yamlText(read)).toBe(`'${read}'`);
    }
    expect(yamlText('text default:"it\'s #1"')).toBe("'text default:\"it''s #1\"'");
    expect(yamlLine(2, "no", false)).toBe("    'no': false");
    expect(yamlLine(1, "Order", null)).toBe("  Order:");
  });

  test("EX-04.2 a value Blueprint would cut or change is none", () => {
    expect(["a-b", "a b", "it's", "", "a:b", 'a"b', "a\tb"].map(draftValue)).toEqual([
      "a-b",
      '"a b"',
      `"it's"`,
      '""',
      null,
      null,
      null,
    ]);
  });
});
