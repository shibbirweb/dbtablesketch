// The SQL formatter's options and database, remembered in this browser (TL-01.2).
import type { SqlFormatOptions } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import {
  defaultSqlFormatOptions,
  nearestSqlFormatNumber,
  readSqlFormatOptions,
  sqlFormatChoices,
} from "./sql-format-options.ts";
import {
  SqlFormatterPreferences,
  sqlFormatterPreferencesStorageKey,
} from "./sql-formatter-preferences.svelte.ts";

function memoryStorage(storedText?: string) {
  const entries = new Map<string, string>();
  if (storedText !== undefined) {
    entries.set(sqlFormatterPreferencesStorageKey, storedText);
  }
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  };
}

const everyChange: SqlFormatOptions[] = [
  ...Object.entries(sqlFormatChoices).flatMap(([name, values]) =>
    values.map((value) => ({ [name]: value }) as SqlFormatOptions),
  ),
  { width: 0 },
  { width: 1000 },
  { blank_lines: 0 },
  { blank_lines: 5 },
  { spaces_around_operators: false },
];

describe("the SQL formatter's preferences", () => {
  test("TL-01.2 every option and value is remembered, the others as they were", () => {
    for (const change of everyChange) {
      const storage = memoryStorage();
      new SqlFormatterPreferences(storage).changeOptions(change);
      expect(new SqlFormatterPreferences(storage).options).toEqual({
        ...defaultSqlFormatOptions,
        ...change,
      });
    }
  });

  test("TL-01.1 the database is remembered, and Reset options leaves it", () => {
    const storage = memoryStorage();
    const preferences = new SqlFormatterPreferences(storage);
    expect(preferences.dialect).toBe("mysql");
    preferences.chooseDialect("sqlite");
    preferences.changeOptions({ indent: "tab", width: 80 });
    preferences.resetOptions();
    const remembered = new SqlFormatterPreferences(storage);
    expect(remembered.dialect).toBe("sqlite");
    expect(remembered.options).toEqual(defaultSqlFormatOptions);
  });

  test("TL-01.2 a value the app does not know has its default and the others stay", () => {
    expect(
      readSqlFormatOptions({
        indent: "3",
        style: "tabular",
        keyword_case: null,
        width: 1001,
        blank_lines: 2,
        spaces_around_operators: "no",
        semicolon: "own_line",
        color: "blue",
      }),
    ).toEqual({
      ...defaultSqlFormatOptions,
      style: "tabular",
      blank_lines: 2,
      semicolon: "own_line",
    });
    const storage = memoryStorage('{"dialect":"oracle","options":{"indent":"8"}}');
    const preferences = new SqlFormatterPreferences(storage);
    expect(preferences.dialect).toBe("mysql");
    expect(preferences.options.indent).toBe("8");
  });

  test("TL-01.2 broken and blocked storage gives the defaults", () => {
    for (const storedText of ["not json", "null", "[]", "3", '{"options":null}']) {
      const { options } = new SqlFormatterPreferences(memoryStorage(storedText));
      expect(options, storedText).toEqual(defaultSqlFormatOptions);
    }
    const blockedPreferences = new SqlFormatterPreferences(null);
    blockedPreferences.changeOptions({ width: 10 });
    expect(blockedPreferences.options.width).toBe(10);
  });

  test("TL-01.2 a number outside its range is brought into it", () => {
    expect(nearestSqlFormatNumber("width", 5000)).toBe(1000);
    expect(nearestSqlFormatNumber("width", -1)).toBe(0);
    expect(nearestSqlFormatNumber("blank_lines", 9)).toBe(5);
    expect(nearestSqlFormatNumber("blank_lines", 2.4)).toBe(2);
    expect(nearestSqlFormatNumber("width", Number.NaN)).toBeNull();
  });
});
