// The columns of the Laravel migrations (EX-03.2): the shared fixture both cores must match, with a
// case for every type of each dialect's catalog, and the PHP they are written in.
import type { Column, Enum, Table } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { typeCatalog } from "../../type-catalog";
import { checkExportFilesFixture } from "../export-files-fixtures";
import { laravelDialectFor, type LaravelDialect } from "./laravel-column-types";
import { columnStatement, isForeignIdColumn, timestampsStatement } from "./laravel-columns";
import { phpCommentLines, phpText, phpValue } from "./php-text";

const dialects = ["mysql", "mariadb", "postgresql", "sqlite"] as const;
type LaravelDialectName = (typeof dialects)[number];

/** A column as the fixture writes it: only what differs from a plain `integer` one. */
type ColumnCase = Partial<Omit<Column, "id" | "type">> & {
  type: { enum_id: string; array_dims: number } | CaseType;
};
type CaseType = {
  name: string;
  params?: (number | string)[];
  array_dims?: number;
  values?: string[];
};

/** The first column is the one written; the others are there for the table's key. */
type StatementCase = {
  name: string;
  dialect: LaravelDialectName;
  columns: ColumnCase[];
  enum_values?: string[];
  enum_type_name?: string;
  checks?: string[];
};

function laravelDialect(dialect: LaravelDialectName): LaravelDialect {
  const laravel = laravelDialectFor(dialect);
  if (!laravel) {
    throw new Error(`${dialect} has no Laravel columns`);
  }
  return laravel;
}

function tableOf(columns: ColumnCase[]): Table {
  return {
    id: "table",
    schema_id: null,
    name: "products",
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns: columns.map((column, position) => ({
      name: "value",
      nullable: false,
      primary_key: false,
      unique: false,
      auto_increment: false,
      identity: null,
      unsigned: false,
      default: null,
      checks: [],
      comment: "",
      ...column,
      id: `column_${position}`,
      type: "enum_id" in column.type ? column.type : { params: [], array_dims: 0, ...column.type },
    })),
    indexes: [],
    checks: [],
    records: null,
  };
}

function statementOf(statementCase: StatementCase) {
  const table = tableOf(statementCase.columns);
  const namedEnum: Enum | undefined = statementCase.enum_values && {
    id: "enum",
    schema_id: null,
    name: "status",
    values: statementCase.enum_values.map((name) => ({ name, comment: "" })),
    comment: "",
  };
  const written = columnStatement(table, table.columns[0]!, {
    laravel: laravelDialect(statementCase.dialect),
    namedEnum,
    enumTypeName: statementCase.enum_type_name,
    checks: statementCase.checks ?? [],
  });
  return { ...statementCase, lines: written.lines, is_primary_key: written.isPrimaryKey };
}

/** Every type of a catalog: without params, with its default params, and as an array. */
function catalogCases(dialect: LaravelDialectName): StatementCase[] {
  return typeCatalog(dialect).types.flatMap((catalogType) => {
    const { name, supports } = catalogType;
    const values = supports.includes("values") ? { values: ["new", "paid"] } : {};
    const enumType =
      dialect === "postgresql" && name === "enum" ? { enum_type_name: "products_value" } : {};
    const typeCase = (caseName: string, type: Omit<CaseType, "name">): StatementCase => ({
      name: `${dialect} ${caseName}`,
      dialect,
      columns: [{ type: { name, ...values, ...type } }],
      ...enumType,
    });
    const params = catalogType.params.flatMap((param) =>
      param.default === null ? [] : [param.default],
    );
    return [
      typeCase(name, {}),
      ...(params.length > 0 ? [typeCase(`${name}(${params.join(", ")})`, { params })] : []),
      ...(supports.includes("array") ? [typeCase(`${name}[]`, { array_dims: 1 })] : []),
    ];
  });
}

const special = (
  name: string,
  dialect: LaravelDialectName,
  columns: ColumnCase | ColumnCase[],
  others: Partial<StatementCase> = {},
): StatementCase => ({
  name: `${dialect}: ${name}`,
  dialect,
  columns: Array.isArray(columns) ? columns : [columns],
  ...others,
});

const text = (value: string) => ({ kind: "string", value }) as const;
const number = (value: number) => ({ kind: "number", value }) as const;
const boolean = (value: boolean) => ({ kind: "boolean", value }) as const;
const expression = (value: string) => ({ kind: "expression", value }) as const;

const countingKey = { auto_increment: true, primary_key: true };
const otherKey: ColumnCase = { name: "code", type: { name: "integer" }, primary_key: true };

const countingCases: StatementCase[] = [
  ...(["mysql", "mariadb"] as const).map((dialect) =>
    special("id() is the unsigned counting bigint key id", dialect, {
      name: "id",
      type: { name: "bigint", params: [20] },
      unsigned: true,
      ...countingKey,
      comment: "The key",
    }),
  ),
  special("a signed counting id", "mysql", {
    name: "id",
    type: { name: "bigint" },
    ...countingKey,
  }),
  ...["tinyint", "smallint", "mediumint", "int", "bigint"].flatMap((name) => [
    special(`an unsigned counting ${name} key`, "mysql", {
      name: "number",
      type: { name },
      unsigned: true,
      ...countingKey,
    }),
    special(`a signed counting ${name} key`, "mysql", {
      name: "number",
      type: { name },
      ...countingKey,
    }),
  ]),
  special("a counting tinyint(1) is no boolean", "mysql", {
    name: "id",
    type: { name: "tinyint", params: [1] },
    ...countingKey,
  }),
  special("a counting column of a key of two", "mysql", [
    { type: { name: "int" }, unsigned: true, ...countingKey },
    otherKey,
  ]),
  special("a counting column next to the key, with a default it drops", "mysql", [
    { type: { name: "int" }, auto_increment: true, nullable: true, default: number(1) },
    otherKey,
  ]),
  special("a text does not count", "mysql", { type: { name: "text" }, auto_increment: true }),
  ...["smallint", "integer", "bigint", "smallserial", "serial", "bigserial"].flatMap((name) => [
    special(`a counting ${name} key`, "postgresql", {
      name: "id",
      type: { name },
      primary_key: true,
      auto_increment: !name.includes("serial"),
    }),
    special(`a counting ${name} of a key of two`, "postgresql", [
      { type: { name }, primary_key: true, auto_increment: !name.includes("serial") },
      otherKey,
    ]),
    special(`a counting ${name} without a key`, "postgresql", {
      type: { name },
      auto_increment: !name.includes("serial"),
    }),
  ]),
  ...["integer", "int", "bigint", "mediumint"].flatMap((name) => [
    special(`a counting ${name} key id`, "sqlite", { name: "id", type: { name }, ...countingKey }),
    special(`a counting ${name} key of another name`, "sqlite", {
      type: { name },
      ...countingKey,
    }),
  ]),
  special("only the whole key counts", "sqlite", [
    { type: { name: "integer" }, ...countingKey },
    otherKey,
  ]),
  special(
    "a counting key with a check",
    "sqlite",
    { name: "id", type: { name: "integer" }, ...countingKey },
    { checks: ["CHECK (id > 0)"] },
  ),
];

const typeCases: StatementCase[] = [
  special("tinyint(1) is a boolean", "mysql", {
    type: { name: "tinyint", params: [1] },
    default: boolean(true),
  }),
  special("an unsigned tinyint(1) is not", "mysql", {
    type: { name: "tinyint", params: [1] },
    unsigned: true,
  }),
  special("a display width is left out", "mysql", { type: { name: "INTEGER", params: [11] } }),
  special("an unsigned bigint", "mysql", { type: { name: "bigint" }, unsigned: true }),
  special("an unsigned decimal", "mysql", {
    type: { name: "numeric", params: [8, 3] },
    unsigned: true,
    nullable: true,
    default: number(0.5),
    comment: "In kilograms",
  }),
  special("a decimal with a precision alone", "mysql", { type: { name: "decimal", params: [5] } }),
  special("an unsigned float with digits", "mysql", {
    type: { name: "float", params: [7, 3] },
    unsigned: true,
  }),
  special("unsigned means nothing on a text", "mysql", { type: { name: "text" }, unsigned: true }),
  special("a text with a length", "mysql", { type: { name: "text", params: [500] } }),
  special("a national type keeps its character set", "mysql", {
    type: { name: "nvarchar", params: [40] },
  }),
  special("a varchar(0), which Laravel would make 255", "mysql", {
    type: { name: "varchar", params: [0] },
  }),
  special("a word as a length", "mysql", { type: { name: "varchar", params: ["max"] } }),
  special("an array is json", "mysql", { type: { name: "int", array_dims: 1 } }),
  special("an unknown type", "mysql", { type: { name: "my type" } }),
  special(
    "a named enum",
    "mysql",
    { type: { enum_id: "enum", array_dims: 0 } },
    {
      enum_values: ["new", "in transit"],
    },
  ),
  special("enum values that need escaping", "mysql", {
    type: { name: "enum", values: ["it's", "a\\b"] },
    default: text("it's"),
  }),
  special(
    "a named enum with its schema",
    "postgresql",
    {
      type: { enum_id: "enum", array_dims: 0 },
      default: text("new"),
    },
    { enum_values: ["new"], enum_type_name: 'shop."Status"' },
  ),
  special(
    "an array of a named enum",
    "postgresql",
    {
      type: { enum_id: "enum", array_dims: 2 },
    },
    { enum_values: ["new"], enum_type_name: "status" },
  ),
  special("a set is text", "postgresql", { type: { name: "set", values: ["a", "b"] } }),
  special("a decimal with a precision alone", "postgresql", {
    type: { name: "numeric", params: [5] },
  }),
  special("bpchar has no limit", "postgresql", { type: { name: "bpchar" } }),
  special("a vector", "postgresql", { type: { name: "vector", params: [1536] } }),
  special("a shape with its coordinate system", "postgresql", {
    type: { name: "geometry", params: ["Point", 4326] },
  }),
  special("a shape without one", "postgresql", {
    type: { name: "geography", params: ["Point"] },
  }),
  special(
    "an enum is text",
    "sqlite",
    { type: { enum_id: "enum", array_dims: 0 } },
    {
      enum_values: ["new"],
      checks: [`CHECK ("value" IN ('new'))`],
    },
  ),
  special("another type name, as typed", "sqlite", { type: { name: "Money", params: [10, 2] } }),
  special("a type name that would end the comment", "sqlite", { type: { name: "a?>\nb" } }),
  special(
    "a checked column",
    "sqlite",
    {
      name: "price",
      type: { name: "numeric", params: [10, 2] },
      default: number(0),
      comment: "In euros\n\nwithout ?> tax",
    },
    { checks: ["CHECK (price >= 0)", `CONSTRAINT "low" CHECK (price < 100)`] },
  ),
  special(
    "a checked column of now, where useCurrent() does nothing",
    "sqlite",
    {
      type: { name: "datetime" },
      default: expression("CURRENT_TIMESTAMP"),
    },
    { checks: ["CHECK (value > '2020')"] },
  ),
  special(
    "a checked column of a type without a method",
    "sqlite",
    { type: { name: "boolean" } },
    {
      checks: ["CHECK (value IN (0, 1))"],
    },
  ),
];

const momentCases = (["mysql", "postgresql", "sqlite"] as const).flatMap((dialect) => {
  const names = {
    mysql: ["datetime", "timestamp", "time"],
    postgresql: ["timestamp", "timestamptz", "time", "timetz"],
    sqlite: ["datetime", "date"],
  }[dialect];
  return names.flatMap((name) => [
    special(`a ${name} of now`, dialect, {
      type: { name },
      default: expression("CURRENT_TIMESTAMP"),
    }),
    // SQLite's CURRENT_TIMESTAMP takes no digits.
    ...(dialect === "sqlite"
      ? []
      : [
          special(`a ${name}(3) of now`, dialect, {
            type: { name, params: [3] },
            default: expression("current_timestamp(3)"),
          }),
        ]),
    special(`a ${name}(0) of a now without digits`, dialect, {
      type: { name, params: [0] },
      default: expression("current_timestamp"),
    }),
  ]);
});

const modifierCases: StatementCase[] = dialects.flatMap((dialect) => [
  special("nullable with a text default and a comment", dialect, {
    type: { name: "varchar", params: [40] },
    nullable: true,
    default: text("it's"),
    comment: "It's a \\ name\nof two lines",
  }),
  special("a null default is not written", dialect, {
    type: { name: "text" },
    nullable: true,
    default: { kind: "null" },
  }),
  special("an empty text", dialect, { type: { name: "text" }, default: text("") }),
  special("a backslash in a default", dialect, { type: { name: "text" }, default: text("a\\b") }),
  special("a large number", dialect, {
    type: { name: "double" },
    default: number(1e21),
  }),
  special("a negative number", dialect, { type: { name: "bigint" }, default: number(-5) }),
  special("a false default", dialect, { type: { name: "boolean" }, default: boolean(false) }),
  special("an expression", dialect, {
    type: { name: "text" },
    default: expression("lower('A')"),
  }),
  special("a column of the key is never nullable", dialect, {
    type: { name: "bigint" },
    primary_key: true,
    nullable: true,
  }),
]);

const quotedNumberCases: StatementCase[] = [
  special("a bit's number is not quoted", "mysql", { type: { name: "bit" }, default: number(1) }),
  special("a blob's number is not quoted", "sqlite", {
    type: { name: "blob" },
    default: number(1),
  }),
  special("a uuid function", "mariadb", { type: { name: "uuid" }, default: expression("uuid()") }),
];

const statementCases = [
  ...dialects.flatMap(catalogCases),
  ...countingCases,
  ...typeCases,
  ...momentCases,
  ...modifierCases,
  ...quotedNumberCases,
];

type TimestampsCase = { name: string; dialect: LaravelDialectName; columns: ColumnCase[] };

const timestampPair = (type: CaseType, updatedAt: Partial<ColumnCase> = {}): ColumnCase[] => [
  { name: "created_at", type, nullable: true },
  { name: "updated_at", type, nullable: true, ...updatedAt },
];
const plainInteger: ColumnCase = { type: { name: "integer" } };

const timestampsCases: TimestampsCase[] = [
  ...dialects.map((dialect) => ({
    name: `${dialect}: the two columns timestamps() makes`,
    dialect,
    columns: [
      plainInteger,
      ...timestampPair({ name: dialect === "sqlite" ? "datetime" : "timestamp" }),
    ],
  })),
  ...(
    [
      ["another type", timestampPair({ name: "datetime" })],
      ["a precision", timestampPair({ name: "timestamp", params: [3] })],
      ["a column that is not nullable", timestampPair({ name: "timestamp" }, { nullable: false })],
      ["a comment", timestampPair({ name: "timestamp" }, { comment: "Changed" })],
      [
        "a default",
        timestampPair({ name: "timestamp" }, { default: expression("CURRENT_TIMESTAMP") }),
      ],
      [
        "a check",
        timestampPair(
          { name: "timestamp" },
          { checks: [{ id: "check", name: null, expression: "updated_at > 0" }] },
        ),
      ],
      ["the other order", timestampPair({ name: "timestamp" }).reverse()],
      ["one of them", timestampPair({ name: "timestamp" }).slice(0, 1)],
    ] as const
  ).map(([name, columns]) => ({
    name: `mysql: not with ${name}`,
    dialect: "mysql" as const,
    columns: [...columns],
  })),
];

const foreignIdCases: { name: string; dialect: LaravelDialectName; column: ColumnCase }[] = [
  ...dialects.flatMap((dialect) =>
    [true, false].map((unsigned) => ({
      name: `${dialect}: a${unsigned ? "n unsigned" : ""} bigint`,
      dialect,
      column: { type: { name: "bigint" }, unsigned },
    })),
  ),
  { name: "postgresql: int8", dialect: "postgresql", column: { type: { name: "int8" } } },
  { name: "postgresql: an integer", dialect: "postgresql", column: { type: { name: "integer" } } },
  {
    name: "postgresql: a counting bigint",
    dialect: "postgresql",
    column: { type: { name: "bigint" }, auto_increment: true },
  },
  {
    name: "postgresql: an array",
    dialect: "postgresql",
    column: { type: { name: "bigint", array_dims: 1 } },
  },
];

test("EX-03.2 columns are the shared fixture's statements, with every catalog type", () => {
  checkExportFilesFixture("laravel-columns.json", {
    statements: statementCases.map(statementOf),
    timestamps: timestampsCases.map((timestampsCase) => {
      const written = timestampsStatement(
        tableOf(timestampsCase.columns),
        laravelDialect(timestampsCase.dialect),
      );
      return {
        ...timestampsCase,
        statement: written?.statement ?? null,
        first_position: written?.firstPosition ?? null,
      };
    }),
    foreign_ids: foreignIdCases.map((foreignIdCase) => ({
      ...foreignIdCase,
      is_foreign_id: isForeignIdColumn(
        tableOf([foreignIdCase.column]).columns[0]!,
        laravelDialect(foreignIdCase.dialect),
      ),
    })),
  });
});

test("EX-03.2 case names are not repeated", () => {
  const names = statementCases.map((statementCase) => statementCase.name);
  expect(names.filter((name, position) => names.indexOf(name) !== position)).toEqual([]);
});

test("EX-03.2 every dialect a Laravel migration is written for has columns, and SQL Server has none yet", () => {
  expect(dialects.map((dialect) => laravelDialectFor(dialect)?.dialect)).toEqual(dialects);
  expect(laravelDialectFor("sqlserver")).toBeUndefined();
});

test("EX-03.2 PHP texts escape quotes and backslashes only", () => {
  expect(phpText("it's a \\ and $value\n\"")).toBe("'it\\'s a \\\\ and $value\n\"'");
  expect(phpValue(["a", "b'"])).toBe("['a', 'b\\'']");
  expect([1.5, 1e21, 1e-7, -0, true, false, null].map(phpValue)).toEqual([
    "1.5",
    "1e+21",
    "1e-7",
    "0",
    "true",
    "false",
    "null",
  ]);
});

test("EX-03.2 PHP comments stay comments", () => {
  expect(phpCommentLines("one\r\n\rtwo ?> three")).toEqual(["// one", "//", "// two ? > three"]);
});
