// The online shop in each dialect (packages/core-protocol/fixtures/online-shop/), shared by the
// export golden files of both cores: the design preview's online shop as the auto layout fixture
// holds it, switched with `dialect.change`. `WRITE_ONLINE_SHOP_FIXTURES=1` rewrites the files.
import { readFileSync, writeFileSync } from "node:fs";

import type { Diagram, Dialect } from "@dbtablesketch/core-protocol";
import { schemaProblems } from "@dbtablesketch/file-format";
import { describe, expect, test } from "vitest";

import { changeDialect, documentOf, openCore } from "./dialect-conversion/dialect-change-session";

const repositoryRoot = new URL("../../../../../../", import.meta.url);
const onlineShopFolder = new URL("packages/core-protocol/fixtures/online-shop/", repositoryRoot);
const sourceFile = new URL(
  "packages/core-protocol/fixtures/auto-layout/online-shop-whole-units.json",
  repositoryRoot,
);

const isWritingFixtures = process.env.WRITE_ONLINE_SHOP_FIXTURES === "1";

const dialects: Dialect[] = ["postgresql", "mysql", "mariadb", "sqlite", "sqlserver"];

function sourceDocument(): Diagram {
  return (JSON.parse(readFileSync(sourceFile, "utf8")) as { document: Diagram }).document;
}

/** Calls `visit` for every object in a document, in the order they are written. */
function visitObjects(value: unknown, visit: (object: Record<string, unknown>) => void): void {
  if (typeof value !== "object" || value === null) {
    return;
  }
  if (!Array.isArray(value)) {
    visit(value as Record<string, unknown>);
  }
  for (const child of Object.values(value)) {
    visitObjects(child, visit);
  }
}

/** The conversion makes random ids for what it adds; fixed ones keep the files the same. */
function replaceNewIds(document: Diagram, source: Diagram): void {
  const sourceIds = new Set<unknown>();
  visitObjects(source, (object) => sourceIds.add(object.id));
  let newIdCount = 0;
  visitObjects(document, (object) => {
    if (typeof object.id === "string" && !sourceIds.has(object.id)) {
      newIdCount += 1;
      object.id = `00000000-0000-7000-8000-${String(newIdCount).padStart(12, "0")}`;
    }
  });
}

async function onlineShopIn(dialect: Dialect): Promise<Diagram> {
  const source = sourceDocument();
  const client = await openCore(source);
  if (dialect !== source.dialect) {
    await changeDialect(client, dialect);
  }
  const document = await documentOf(client);
  client.close();
  replaceNewIds(document, source);
  // A change stamps the time and the app's version; the files keep the source's.
  document.meta = source.meta;
  return document;
}

describe("the online shop in each dialect", () => {
  for (const dialect of dialects) {
    test(`CR-06.1 the ${dialect} online shop file is the converted online shop`, async () => {
      const document = await onlineShopIn(dialect);
      const fileText = `${JSON.stringify(document, null, 2)}\n`;
      const file = new URL(`${dialect}.dbts.json`, onlineShopFolder);
      if (isWritingFixtures) {
        writeFileSync(file, fileText);
      }
      expect(readFileSync(file, "utf8")).toBe(fileText);
      expect(document.dialect).toBe(dialect);
      expect(schemaProblems(document)).toEqual([]);
    });
  }
});
