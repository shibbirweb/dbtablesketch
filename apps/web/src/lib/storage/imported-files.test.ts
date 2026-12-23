// Which files the core reads into a new diagram, and what that diagram is called.
import { describe, expect, test } from "vitest";

import { isOpenableFileName } from "./file-storage.ts";
import { importedDiagramName, isImportedFileName } from "./imported-files.ts";

describe("imported files", () => {
  test("PG-09.1 IM-09.7 .sql, .dbml and .rb files are read into a new diagram named after them", () => {
    const namesByFile = {
      "shop.sql": "shop",
      "shop.dbml": "shop",
      "schema.rb": "schema",
      "Shop.V2.DBML": "Shop.V2",
    };
    for (const [fileName, diagramName] of Object.entries(namesByFile)) {
      expect(isImportedFileName(fileName)).toBe(true);
      expect(isOpenableFileName(fileName)).toBe(true);
      expect(importedDiagramName(fileName)).toBe(diagramName);
    }
  });

  test("a diagram file, or any other file, is not one of them", () => {
    for (const fileName of ["blog.dbts.json", "blog.json", "shop.dbml.txt", "dbml"]) {
      expect(isImportedFileName(fileName)).toBe(false);
      expect(importedDiagramName(fileName)).toBeUndefined();
    }
  });
});
