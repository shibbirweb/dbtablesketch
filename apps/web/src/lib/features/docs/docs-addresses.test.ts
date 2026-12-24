// The addresses of the docs' tables and columns (DC-02.1, DC-04.1).
import { describe, expect, test } from "vitest";

import {
  docsColumnAddress,
  docsTableAddress,
  readDocsColumnName,
  readDocsTableName,
} from "./docs-addresses.ts";
import type { DocsTableName } from "./docs-description.ts";

const docsAddress = "/app/d/shop/docs";
/** The path and the hash as a browser's address bar has them. */
const inBrowser = (address: string) => new URL(address, "https://example.test");

describe("the docs' addresses", () => {
  test("DC-02.1 a table's page is named after it, below its schema when it has one", () => {
    expect(docsTableAddress(docsAddress, { schemaName: null, name: "users" })).toBe(
      "/app/d/shop/docs/users",
    );
    expect(docsTableAddress(docsAddress, { schemaName: "core", name: "users" })).toBe(
      "/app/d/shop/docs/core/users",
    );
    expect(docsTableAddress(docsAddress, { schemaName: null, name: "a/b c" })).toBe(
      "/app/d/shop/docs/a%2Fb%20c",
    );
  });

  test("DC-04.1 a column's address is its table's with the column in the hash", () => {
    expect(docsColumnAddress(docsAddress, { schemaName: null, name: "users" }, "full name")).toBe(
      "/app/d/shop/docs/users#column-full%20name",
    );
  });

  test.each([
    "users",
    "Users",
    "order/items",
    "a.b",
    ".",
    "..",
    "two words",
    "café_ñandú",
    "表",
    "100%",
    "%2F",
    "a?b#c&d=e",
    '"quoted"',
    "back\\slash",
    "<script>",
  ])("DC-02.1 DC-04.2 the name %j is read back as it was written", (name) => {
    const tables: DocsTableName[] = [
      { schemaName: null, name },
      { schemaName: name, name: "users" },
      { schemaName: "core", name },
    ];
    for (const table of tables) {
      const { pathname, hash } = inBrowser(docsColumnAddress(docsAddress, table, name));
      expect(readDocsTableName(docsAddress, pathname)).toEqual(table);
      expect(readDocsColumnName(hash)).toBe(name);
    }
  });

  test("the overview names no table, and other hashes no column", () => {
    expect(readDocsTableName(docsAddress, docsAddress)).toBeNull();
    expect(readDocsTableName(docsAddress, `${docsAddress}/`)).toBeNull();
    expect(readDocsColumnName("")).toBeNull();
    expect(readDocsColumnName("#indexes")).toBeNull();
  });

  test("a badly encoded name is taken as written", () => {
    expect(readDocsTableName(docsAddress, `${docsAddress}/100%`)).toEqual({
      schemaName: null,
      name: "100%",
    });
  });
});
