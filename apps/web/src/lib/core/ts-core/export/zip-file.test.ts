// The zip of an export with several files (EX-03.1): the shared fixtures both cores must match, and
// the `unzip` of this machine reading what the writer gives.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { exportResult } from "../requests/export-requests";
import { checkExportFilesFixture } from "./export-files-fixtures";
import type { ExportedFile } from "./exporter";
import { crc32, zipOf } from "./zip-file";

type ZipCase = { name: string; exported_at: number; files: ExportedFile[] };

const migrationFiles: ExportedFile[] = [
  { path: "database/migrations/create_users_table.php", text: "<?php\n\n// users\n" },
  { path: "database/migrations/create_posts_table.php", text: "<?php\n\n// posts\n" },
];

const otherScriptFiles: ExportedFile[] = [
  { path: "ব্যবহারকারী.php", text: "নাম\n" },
  { path: "用户/订单.php", text: "名前と注文\n" },
  { path: "café-📦.php", text: "Größe 📦\n" },
];

const zipCases: ZipCase[] = [
  {
    name: "two files in a folder",
    exported_at: Date.UTC(2026, 11, 23, 14, 35, 57, 999),
    files: migrationFiles,
  },
  { name: "no files", exported_at: Date.UTC(2026, 11, 23), files: [] },
  {
    name: "an empty file",
    exported_at: Date.UTC(2028, 1, 29, 23, 59, 59),
    files: [{ path: "empty.php", text: "" }],
  },
  {
    name: "names and texts in other scripts",
    exported_at: Date.UTC(2026, 0, 1),
    files: otherScriptFiles,
  },
  {
    name: "a time before 1980",
    exported_at: 0,
    files: [{ path: "early.txt", text: "early" }],
  },
  {
    name: "a time after 2107",
    exported_at: Date.UTC(2200, 5, 15, 12),
    files: [{ path: "late.txt", text: "late" }],
  },
];

test("EX-03.1 the shared zip fixtures are what this core writes", () => {
  checkExportFilesFixture(
    "zip.json",
    zipCases.map((zipCase) => ({
      ...zipCase,
      base64: Buffer.from(zipOf(zipCase.files, zipCase.exported_at)).toString("base64"),
    })),
  );
});

test("the checksum is the CRC-32 of the zip format", () => {
  expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  expect(crc32(new Uint8Array())).toBe(0);
});

test("a path or a number of files the format cannot count fails with too_large", () => {
  const tooLarge = expect.objectContaining({ code: "too_large" });
  expect(() => zipOf([{ path: "a".repeat(65_536), text: "" }], 0)).toThrow(tooLarge);
  const file = { path: "a", text: "" };
  expect(() => zipOf(Array<ExportedFile>(65_536).fill(file), 0)).toThrow(tooLarge);
  expect(zipOf(Array<ExportedFile>(65_535).fill(file), 0).length).toBeGreaterThan(65_535);
});

test("EX-03.1 an export of several files is answered with their zip, and a text with its bytes", () => {
  const exportedAt = Date.UTC(2026, 11, 23);
  const zipped = exportResult(
    { filename: "Shop.zip", mime: "text/plain", content: migrationFiles },
    exportedAt,
  );
  expect(zipped).toMatchObject({ filename: "Shop.zip", mime: "application/zip" });
  expect(new Uint8Array(zipped.bytes)).toEqual(zipOf(migrationFiles, exportedAt));
  const text = exportResult({ filename: "Shop.txt", mime: "text/plain", content: "é" }, exportedAt);
  expect(text).toMatchObject({ filename: "Shop.txt", mime: "text/plain" });
  expect(new Uint8Array(text.bytes)).toEqual(new Uint8Array([0xc3, 0xa9]));
});

const hasUnzip = spawnSync("unzip", ["-v"]).status === 0;

// Skipped where this machine has no `unzip`: the shared fixtures above still hold the bytes.
describe.skipIf(!hasUnzip)("unzip reads the zip", () => {
  let folder = "";

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "dbtablesketch-zip-"));
  });

  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  function runUnzip(...unzipArguments: string[]) {
    return spawnSync("unzip", unzipArguments, {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, LC_ALL: "C.UTF-8" },
    });
  }

  for (const { name, files, exported_at } of zipCases.filter(({ files }) => files.length > 0)) {
    test(`EX-03.1 ${name}`, () => {
      writeFileSync(join(folder, "export.zip"), zipOf(files, exported_at));
      const integrity = runUnzip("-t", "export.zip");
      expect(integrity.stdout).toContain("No errors detected");
      expect(integrity.status).toBe(0);
      // The names are read from the unpacked files: `unzip` lists some of them with `?`.
      const unpackedFolder = mkdtempSync(join(folder, "unpacked-"));
      expect(runUnzip("-q", "export.zip", "-d", unpackedFolder).status).toBe(0);
      for (const { path, text } of files) {
        expect(runUnzip("-p", "export.zip", path).stdout).toBe(text);
        expect(readFileSync(join(unpackedFolder, path), "utf8")).toBe(text);
      }
    });
  }
});
