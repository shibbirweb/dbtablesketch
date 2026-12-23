// The shared fixtures of exports with several files (packages/core-protocol/fixtures/export-files/),
// for the tests of the zip and of the table order: `WRITE_EXPORT_FILES_FIXTURES=1` rewrites them
// from this core, and the Rust core's test reads them.
import { readFileSync, writeFileSync } from "node:fs";
import { expect } from "vitest";

const exportFilesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/export-files/",
  import.meta.url,
);

/** Writes the cases when asked, then checks the file holds exactly them. */
export function checkExportFilesFixture(fileName: string, cases: unknown): void {
  const fixtureFile = new URL(fileName, exportFilesFolder);
  const fileText = `${JSON.stringify(cases, null, 2)}\n`;
  if (process.env.WRITE_EXPORT_FILES_FIXTURES === "1") {
    writeFileSync(fixtureFile, fileText);
  }
  expect(readFileSync(fixtureFile, "utf8")).toBe(fileText);
}
