import { expect, test } from "bun:test";
import { generatedTypeDifferences } from "./generated-protocol-types";

const diagramText = 'export type Diagram = { format: "dbtablesketch" };\n';
const dialectText = 'export type Dialect = "mysql" | "sqlite";\n';

test("CR-03.13 a fresh generation equal to the committed files passes", () => {
  const files = new Map([
    ["Diagram.ts", diagramText],
    ["Dialect.ts", dialectText],
  ]);
  expect(generatedTypeDifferences(files, new Map(files))).toEqual([]);
});

test("CR-03.13 a changed, a new and a left over file each fail and are named", () => {
  const committedFiles = new Map([
    ["Diagram.ts", diagramText],
    ["Removed.ts", "export type Removed = string;\n"],
  ]);
  const freshFiles = new Map([
    ["Diagram.ts", diagramText.replace('"dbtablesketch"', "string")],
    ["Dialect.ts", dialectText],
  ]);
  expect(generatedTypeDifferences(committedFiles, freshFiles)).toEqual([
    "Diagram.ts differs from what its Rust type generates",
    "Dialect.ts is generated but not committed",
    "Removed.ts is committed but no Rust type generates it any more",
  ]);
});
