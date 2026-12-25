// The file format page of the user docs names the version the app writes, its example opens in the
// app's own reader, and its table has every part of the file.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  currentFormatVersion,
  readDiagramFile,
  schema,
} from "../../../packages/file-format/src/index";

const repositoryFolder = join(import.meta.dir, "..", "..", "..");
const fileFormatPage = readFileSync(
  join(repositoryFolder, "docs", "wiki", "reference", "file-format.md"),
  "utf8",
);
const exampleFile = /```json\n([\s\S]*?)```/.exec(fileFormatPage)?.[1] ?? "";

/** The fields named in the first cells of the table under "The parts". */
function partsOnThePage(page: string): string[] {
  const section = page.split(/^## /m).find((part) => part.startsWith("The parts\n")) ?? "";
  return section
    .split("\n")
    .filter((line) => line.startsWith("| `"))
    .flatMap((line) => [...(line.split("|")[1] ?? "").matchAll(/`([^`]+)`/g)])
    .map(([, field = ""]) => field);
}

describe("file format page", () => {
  test("WS-03.4 the example is a file of the current version that the app opens", () => {
    const result = readDiagramFile(exampleFile);
    expect(result).toMatchObject({ ok: true });
    expect(JSON.parse(exampleFile).format_version).toBe(currentFormatVersion);
    expect(fileFormatPage).toContain(`now \`${currentFormatVersion}\``);
  });

  test("WS-03.4 the table has every part of the file, in the file's order", () => {
    expect(partsOnThePage(fileFormatPage)).toEqual(Object.keys(schema.properties as object));
  });
});
