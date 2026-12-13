// The shared catalogs (packages/core-protocol/fixtures/catalog/): what `typeCatalog` gives for
// each of the five dialects. The Rust core's test (crates/dbtablesketch-core/tests/catalog_fixtures.rs)
// sends `catalog.get` for the same dialects and compares its answer with these files, so both
// cores give the same catalog. `WRITE_CATALOG_FIXTURES=1` rewrites the files from this core.
import { readFileSync, writeFileSync } from "node:fs";

import type { Dialect } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { typeCatalog } from "./index";

const catalogFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/catalog/",
  import.meta.url,
);

const dialects: readonly Dialect[] = ["mysql", "mariadb", "postgresql", "sqlserver", "sqlite"];

const isWritingFixtures = process.env.WRITE_CATALOG_FIXTURES === "1";

describe("shared catalogs", () => {
  for (const dialect of dialects) {
    test(`the catalog file of ${dialect} matches typeCatalog`, () => {
      const catalogText = `${JSON.stringify(typeCatalog(dialect), null, 1)}\n`;
      const catalogFile = new URL(`${dialect}.json`, catalogFolder);
      if (isWritingFixtures) {
        writeFileSync(catalogFile, catalogText);
      }
      expect(readFileSync(catalogFile, "utf8")).toBe(catalogText);
    });
  }
});
