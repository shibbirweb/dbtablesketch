// The code editor's DBML grammar on the fixtures of the core's DBML tests, and the parser file the
// generator writes from it.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { buildParserFile } from "@lezer/generator";
import { describe, expect, test } from "vitest";

import { parser } from "./dbml-parser.ts";

const dbmlFolder = fileURLToPath(
  new URL("../../../../../../../crates/dbtablesketch-core/src/dbml/", import.meta.url),
);

function dbmlFilesIn(folder: string): string[] {
  return readdirSync(`${dbmlFolder}${folder}`)
    .filter((fileName) => fileName.endsWith(".dbml"))
    .map((fileName) => `${folder}/${fileName}`);
}

/** The core's tests read these to a document, so they are the valid ones. */
const validFixtureNames = new Set(
  readdirSync(`${dbmlFolder}fixtures/documents`).map((fileName) =>
    fileName.replace(/\.json$/, ".dbml"),
  ),
);
const validFixtures = [
  "every-branch-schema.dbml",
  // Read by the parser's tests alone: `Dep` blocks, and signs in type arguments.
  "fixtures/dbml-core/dependency-pipeline.dbml",
  "fixtures/dbml-core/signed-numbers.dbml",
  ...[...dbmlFilesIn("fixtures"), ...dbmlFilesIn("fixtures/dbml-core")].filter((path) =>
    validFixtureNames.has(path.slice(path.lastIndexOf("/") + 1)),
  ),
];

/** Each error node with the text around it. */
function errorsIn(text: string): string[] {
  const errors: string[] = [];
  parser.parse(text).iterate({
    enter: (node) => {
      if (node.type.isError) {
        errors.push(`${node.from}: ${text.slice(Math.max(0, node.from - 20), node.to + 20)}`);
      }
    },
  });
  return errors;
}

describe("the DBML grammar of the code editor", () => {
  test("CM-06.1 there is a valid fixture for every document of the core's tests", () => {
    expect(validFixtures).toHaveLength(validFixtureNames.size + 3);
  });

  test.each(validFixtures)("CM-06.1 reads %s without an error node", (path) => {
    expect(errorsIn(readFileSync(`${dbmlFolder}${path}`, "utf8"))).toEqual([]);
  });

  test("a line that is not finished costs the lines after it nothing", () => {
    const text =
      "Table users {\n  id int [pk]\n  email\n  name varchar(20)\n}\n\nTable posts {\n}\n";
    const columns: string[] = [];
    parser.parse(text).iterate({
      enter: (node) => {
        if (node.name === "ColumnName") {
          columns.push(text.slice(node.from, node.to));
        }
      },
    });
    expect(columns).toEqual(["id", "email", "name"]);
  });

  test("dbml-parser.ts is what `bun run build:grammar` writes", () => {
    const readHere = (fileName: string) => readFileSync(new URL(fileName, import.meta.url), "utf8");
    const { parser: parserFile, terms } = buildParserFile(readHere("dbml.grammar"), {
      fileName: "dbml.grammar",
      typeScript: true,
    });
    expect(readHere("dbml-parser.terms.ts")).toBe(terms);
    // The command names the terms file and its own file; the tables are what has to be the same.
    const tablesOf = (file: string) => file.slice(file.indexOf("LRParser.deserialize"));
    expect(tablesOf(readHere("dbml-parser.ts"))).toBe(tablesOf(parserFile));
  });
});
