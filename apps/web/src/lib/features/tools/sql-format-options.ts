// The SQL formatter's options (TL-01.2): their values, ranges and defaults, which are the core's
// (`sql.format` in docs/plans/09-core-interface.md).
import type { SqlFormatOptions } from "@dbtablesketch/core-protocol";

export type AllSqlFormatOptions = Required<SqlFormatOptions>;

export const defaultSqlFormatOptions: Readonly<AllSqlFormatOptions> = {
  indent: "2",
  style: "standard",
  keyword_case: "as_written",
  type_case: "as_written",
  function_case: "as_written",
  identifier_case: "as_written",
  logical_operators: "after",
  width: 50,
  blank_lines: 1,
  spaces_around_operators: true,
  semicolon: "same_line",
};

const wordCases = ["as_written", "upper", "lower"] as const;

/** The options with a list of values. */
export const sqlFormatChoices = {
  indent: ["2", "4", "8", "tab"],
  style: ["standard", "tabular"],
  keyword_case: wordCases,
  type_case: wordCases,
  function_case: wordCases,
  identifier_case: wordCases,
  logical_operators: ["before", "after"],
  semicolon: ["same_line", "own_line"],
} as const satisfies { [Name in keyof AllSqlFormatOptions]?: readonly AllSqlFormatOptions[Name][] };

export type SqlFormatChoiceName = keyof typeof sqlFormatChoices;

/** The options that are a whole number. */
export const sqlFormatRanges = {
  width: { lowest: 0, highest: 1000 },
  blank_lines: { lowest: 0, highest: 5 },
} as const;

export type SqlFormatNumberName = keyof typeof sqlFormatRanges;

export function isSqlFormatNumber(name: SqlFormatNumberName, value: unknown): value is number {
  const { lowest, highest } = sqlFormatRanges[name];
  return (
    typeof value === "number" && Number.isInteger(value) && value >= lowest && value <= highest
  );
}

/** The nearest number the option takes; null when there is no number. */
export function nearestSqlFormatNumber(name: SqlFormatNumberName, value: number): number | null {
  if (Number.isNaN(value)) {
    return null;
  }
  const { lowest, highest } = sqlFormatRanges[name];
  return Math.min(highest, Math.max(lowest, Math.round(value)));
}

/** The options in a value of unknown origin; what is missing or unknown has its default. */
export function readSqlFormatOptions(stored: unknown): AllSqlFormatOptions {
  const fields = (typeof stored === "object" && stored !== null ? stored : {}) as Record<
    string,
    unknown
  >;
  const known: Record<string, unknown> = {};
  for (const [name, values] of Object.entries(sqlFormatChoices)) {
    if ((values as readonly unknown[]).includes(fields[name])) {
      known[name] = fields[name];
    }
  }
  for (const name of Object.keys(sqlFormatRanges) as SqlFormatNumberName[]) {
    if (isSqlFormatNumber(name, fields[name])) {
      known[name] = fields[name];
    }
  }
  if (typeof fields.spaces_around_operators === "boolean") {
    known.spaces_around_operators = fields.spaces_around_operators;
  }
  return { ...defaultSqlFormatOptions, ...known };
}
