// A Rails schema.rb through `import.parse` (IM-10): detection, the dialect, refusals and Mastodon's
// file. The detection cases are shared with the Rust core
// (crates/dbtablesketch-core/src/import/rails/rails_importer_tests.rs).
import { readFileSync } from "node:fs";

import type { Dialect } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import detection from "../../../../../../../../packages/core-protocol/fixtures/rails-import/detection.json";
import { CoreClient, CoreRequestError } from "../../../core-client";
import { createTypescriptCore } from "../../index";
import { detectImporter } from "../index";
import { railsDialectOf } from "./rails-dialect";
import { readSchemaCalls } from "./rails-tables";

const mastodonFile = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/rails-import/mastodon/schema.rb",
  import.meta.url,
);
const tenMegabytes = 10 * 1024 * 1024;
/** Wide enough for a slow machine; a reader that is not linear takes far longer. */
const widestTime = 60_000;

function parseRails(text: string, dialect: Dialect = "mysql") {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  const bytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
  return client
    .request("new", { name: "Shop", dialect })
    .then(() => client.request("import.parse", { bytes }))
    .finally(() => client.close());
}

describe("detection", () => {
  for (const { name, source, is_rails: isRails } of detection.detected) {
    test(`IM-10.7 IM-02.1 ${name} ${isRails ? "is" : "is not"} Rails`, () => {
      expect(detectImporter(source)?.format === "rails").toBe(isRails);
    });
  }

  for (const { name, calls, chosen, diagram, dialect } of detection.dialects) {
    test(`IM-10.7 the dialect of ${name}`, () => {
      const source = `ActiveRecord::Schema[8.1].define(version: 1) do\n${calls}\nend\n`;
      const found = railsDialectOf(
        readSchemaCalls(source),
        chosen as Dialect | null,
        diagram as Dialect | null,
      );
      expect(found === "sqlserver" ? "postgresql" : found).toBe(dialect);
    });
  }

  for (const { name, source, line, column } of detection.refused) {
    test(`IM-10.7 ${name} is refused with its place`, async () => {
      const failure = await parseRails(source).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(CoreRequestError);
      expect(failure).toMatchObject({ code: "parse_error", details: { line, column } });
      expect((failure as Error).message).toContain(`line ${line}, column ${column}`);
    });
  }
});

describe("Mastodon's schema.rb", () => {
  const source = readFileSync(mastodonFile, "utf8");
  const lines = source.split("\n");
  const linesWith = (pattern: RegExp) =>
    lines.flatMap((text, index) => (pattern.test(text) ? [index + 1] : []));

  test("IM-10.1 the log counts its tables, foreign keys and indexes", async () => {
    const { format, dialect, stats } = await parseRails(source);
    expect({ format, dialect }).toEqual({ format: "rails", dialect: "postgresql" });
    expect(stats.tables).toBe(linesWith(/^ {2}create_table /).length);
    expect(stats.tables).toBe(123);
    expect(stats.relationships).toBe(linesWith(/^ {2}add_foreign_key /).length);
    expect(stats.relationships).toBe(166);
    // A composite primary key is an index of its own kind, which is no `t.index` line.
    const compositeKeys = linesWith(/^ {2}create_table .*primary_key: \[/).length;
    expect(compositeKeys).toBe(3);
    expect(stats.indexes - compositeKeys).toBe(linesWith(/^ {4}t\.index /).length);
    expect(stats.indexes - compositeKeys).toBe(230);
  });

  test("IM-10.6 the log lists each line that loses something, and no other", async () => {
    const { warnings, skipped } = await parseRails(source, "postgresql");
    const warnedLines = (pattern: RegExp) =>
      warnings.flatMap(({ line, message }) => (pattern.test(message) ? [line] : []));
    const conditions = /covers rows where|unique only for rows where/;
    expect(warnedLines(conditions)).toEqual(linesWith(/ where: "/));
    expect(warnedLines(/opclass is not kept/)).toEqual(linesWith(/ opclass: /));
    expect(warnedLines(/NULLS LAST of last_status_at/)).toEqual(linesWith(/NULLS LAST" }/));
    const expectedCount = [/ where: "/, / opclass: /, /NULLS LAST" }/].flatMap(linesWith).length;
    expect(warnings).toHaveLength(expectedCount);
    expect(skipped).toEqual([
      { line: 15, statement: 'enable_extension "pg_catalog.plpgsql"' },
      { line: 1742, statement: 'create_view "instances"' },
      { line: 1764, statement: 'add_index "instances"' },
      { line: 1765, statement: 'add_index "instances"' },
      { line: 1767, statement: 'create_view "user_ips"' },
    ]);
  });

  test(
    "ten megabytes of its tables are read whole",
    async () => {
      const tables = lines.slice(
        16,
        lines.findIndex((text) => text.startsWith("  create_view")),
      );
      const count = Math.floor(tenMegabytes / (tables.join("\n").length * 1.04));
      const copies = Array.from({ length: count }, (_, index) =>
        tables
          .join("\n")
          .replace(/^( {2}(?:create_table|add_foreign_key) ")(\w+)"/gm, `$1$2_${index}"`),
      );
      const text = `ActiveRecord::Schema.define do\n${copies.join("\n")}\nend\n`;
      expect(text.length).toBeGreaterThan(tenMegabytes * 0.9);
      expect((await parseRails(text)).stats.tables).toBe(123 * count);
    },
    widestTime,
  );
});
