// The shared export fixtures (packages/core-protocol/fixtures/export/): what the `export` request
// gives back for each valid file format fixture, per format and scope. The Rust core's test
// (crates/dbtablesketch-core/tests/export_fixtures.rs) opens the same diagrams, sends the same
// requests and compares its answers with these files byte for byte (CR-03.7, CR-03.8).
// `WRITE_EXPORT_FIXTURES=1` rewrites the files from this core.
import { readFileSync, writeFileSync } from "node:fs";

import type { ExportFormat, Scope } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";

type ExportRequest = { format: ExportFormat; scope: Scope; options: Record<string, unknown> };

type ExportEntry = ExportRequest & { filename: string; mime: string; text: string };

const validFixturesFolder = new URL(
  "../../../../../../../packages/file-format/fixtures/valid/",
  import.meta.url,
);

const exportFixturesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/export/",
  import.meta.url,
);

const isWritingFixtures = process.env.WRITE_EXPORT_FIXTURES === "1";

/** The Sales group of `every-field`: it brings customers, orders, its note, their enum and schema. */
const salesGroupId = "01a2291d-7571-7140-82f0-63944edbbcb4";
const tagsTableId = "01a2291d-7571-7156-a7b6-d1ce6525eb8d";
const looseNoteId = "01a2291d-7571-715b-aa06-dc34ffeeda87";
/** The posts table of `blog`: alone it leaves out its relationship to users. */
const postsTableId = "01a2291d-7571-713b-bbb7-9ca1f3ea590a";

/** The requests of each case, named after its diagram in the valid file format fixtures. */
const exportRequestsByCase: Record<string, ExportRequest[]> = {
  blog: [
    { format: "json", scope: "all", options: {} },
    { format: "dbml", scope: "all", options: {} },
    { format: "dbml", scope: { ids: [postsTableId] }, options: {} },
  ],
  empty: [
    { format: "json", scope: "all", options: {} },
    { format: "dbml", scope: "all", options: {} },
  ],
  "every-field": [
    { format: "json", scope: "all", options: {} },
    { format: "json", scope: { ids: [salesGroupId] }, options: {} },
    { format: "json", scope: { ids: [tagsTableId, looseNoteId] }, options: {} },
    { format: "dbml", scope: "all", options: {} },
    { format: "dbml", scope: { ids: [salesGroupId] }, options: {} },
    { format: "dbml", scope: { ids: [tagsTableId, looseNoteId] }, options: {} },
  ],
};

async function exportEntries(caseName: string): Promise<ExportEntry[]> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  const bytes = readFileSync(new URL(`${caseName}.dbts.json`, validFixturesFolder));
  await client.request("open", { bytes: bytes.slice().buffer as ArrayBuffer });
  const entries: ExportEntry[] = [];
  for (const exportRequest of exportRequestsByCase[caseName]!) {
    const exported = await client.request("export", exportRequest);
    entries.push({
      ...exportRequest,
      filename: exported.filename,
      mime: exported.mime,
      text: new TextDecoder().decode(exported.bytes),
    });
  }
  return entries;
}

describe("shared export fixtures", () => {
  for (const caseName of Object.keys(exportRequestsByCase)) {
    test(`the export file of ${caseName} matches the export request`, async () => {
      const fileText = `${JSON.stringify(await exportEntries(caseName), null, 2)}\n`;
      const exportFile = new URL(`${caseName}.json`, exportFixturesFolder);
      if (isWritingFixtures) {
        writeFileSync(exportFile, fileText);
      }
      expect(readFileSync(exportFile, "utf8")).toBe(fileText);
    });
  }
});
