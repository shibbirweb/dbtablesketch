import { describe, expect, test } from "vitest";

import { keepToolText, keptToolTextStorageKey, takeToolText } from "./kept-tool-text.ts";

function memoryStorage() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

describe("the text kept while signing in", () => {
  test("IM-12.3 comes back once, with its dialect", () => {
    const storage = memoryStorage();
    const toolText = { text: "CREATE TABLE a (id int);", dialect: "mariadb" } as const;
    expect(keepToolText("sql-to-diagram", toolText, () => storage)).toBe(true);
    expect(takeToolText("sql-to-diagram", () => storage)).toEqual(toolText);
    expect(storage.entries.size).toBe(0);
    expect(takeToolText("sql-to-diagram", () => storage)).toBeNull();
  });

  test("IM-12.3 another page leaves it for its own", () => {
    const storage = memoryStorage();
    keepToolText("sql-to-diagram", { text: "x", dialect: null }, () => storage);
    expect(takeToolText("dbml-to-diagram", () => storage)).toBeNull();
    expect(takeToolText("sql-to-diagram", () => storage)).toEqual({ text: "x", dialect: null });
  });

  test("IM-12.3 a browser that refuses to keep it says so", () => {
    const refuse = () => {
      throw new DOMException("", "QuotaExceededError");
    };
    const storage = { ...memoryStorage(), setItem: refuse };
    expect(keepToolText("sql-to-diagram", { text: "x", dialect: null }, () => storage)).toBe(false);
    expect(takeToolText("sql-to-diagram", refuse)).toBeNull();
  });

  test("a value that is no kept text is dropped", () => {
    const storage = memoryStorage();
    storage.setItem(keptToolTextStorageKey, "null");
    expect(takeToolText("sql-to-diagram", () => storage)).toBeNull();
    expect(storage.entries.size).toBe(0);
  });
});
