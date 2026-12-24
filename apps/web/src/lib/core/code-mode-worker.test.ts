// Code mode through the real modules (`core.wasm` and `dbml.wasm`) in their workers, started as the
// app starts them: the text is read, edits change the diagram, and a reader that is stopped loses
// neither. The rules themselves are tested in the core (`code_mode/tests.rs`).
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import type { DbmlDiagnostic } from "@dbtablesketch/core-protocol";

import type { CoreClient } from "./core-client";
import { startCoreWorker } from "./start-core-worker";

const shopText = `// The shop 🛒
Table customers {
  id int [pk]
  name text // shown on the bill
}

Table orders {
  id int [pk]
  customer_id int
}

Ref: orders.customer_id > customers.id
`;

/** A client with a new diagram made by typing the shop. */
async function shopClient(): Promise<{ client: CoreClient; textRevision: number }> {
  const client = startCoreWorker();
  await client.request("new", { name: "Shop", dialect: "postgresql" });
  const written = await client.request("dbml.get", {});
  // Only the comment that shows the syntax (CM-14.1), which the typed text takes the place of.
  expect(written.text).toMatch(/^(\/\/.*\n)+\n$/);
  expect(written.diagnostics).toEqual([]);
  const edited = await client.request("dbml.edit", {
    changes: [{ from: 0, to: written.text.length, insert: shopText }],
    editor_revision: written.text_revision,
  });
  expect(edited.errors).toEqual([]);
  return { client, textRevision: edited.text_revision };
}

/** The change that puts `replacement` in the place of `found` in the shop's text. */
function changeOf(found: string, replacement: string) {
  const from = shopText.indexOf(found);
  expect(from).toBeGreaterThanOrEqual(0);
  return { from, to: from + found.length, insert: replacement };
}

describe("code mode in the WebAssembly core's workers", () => {
  test("CM-03.5 an edit behind an emoji changes the diagram as one step, and undo sends the text's edit", async () => {
    const { client, textRevision } = await shopClient();
    const before = await client.request("diagram.summary", {});
    expect(before).toMatchObject({ tables: 2, columns: 4, relationships: 1 });
    const edited = await client.request("dbml.edit", {
      changes: [
        changeOf("name text", "name text\n  email text"),
        changeOf("  customer_id int\n", "  customer_id int\n  total int\n"),
      ],
      editor_revision: textRevision,
    });
    expect(edited.errors).toEqual([]);
    expect(await client.request("diagram.summary", {})).toMatchObject({ tables: 2, columns: 6 });

    const textEdits: unknown[] = [];
    client.on("dbml.edits", (payload) => textEdits.push(payload));
    await client.request("undo", {});
    expect(textEdits).toHaveLength(1);
    const { text } = await client.request("dbml.get", {});
    client.close();
    expect(text).toBe(shopText);
  }, 60_000);

  test("CM-04.1 a change on the canvas is answered, then changes its lines of the text, and undo brings the comments back", async () => {
    const { client } = await shopClient();
    const textEdits: unknown[] = [];
    const isTextChanged = new Promise<void>((resolve) => {
      client.on("dbml.edits", (payload) => {
        textEdits.push(payload);
        resolve();
      });
    });
    const { matches } = await client.request("search", { query: "customers", limit: 1 });
    await client.request("apply", {
      label: "Delete table",
      merge_key: null,
      ops: [{ op: "table.delete", id: matches[0]!.id }],
    });
    expect(textEdits).toEqual([]);
    await isTextChanged;
    const followed = await client.request("dbml.get", {});
    expect(followed.text).toBe("\nTable orders {\n  id int [pk]\n  customer_id int\n}\n\n");
    expect(followed.diagnostics).toEqual([]);
    await client.request("undo", {});
    const { text } = await client.request("dbml.get", {});
    client.close();
    expect(text).toBe(shopText);
  }, 60_000);

  test("CM-03.7 the text comes back byte for byte from the saved file", async () => {
    const { client } = await shopClient();
    const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
    const rewritten: unknown[] = [];
    client.on("dbml.rewritten", (payload) => rewritten.push(payload));
    await client.request("open", { bytes });
    const { text, diagnostics } = await client.request("dbml.get", {});
    client.close();
    expect(text).toBe(shopText);
    expect(diagnostics).toEqual([]);
    expect(rewritten).toEqual([]);
  }, 60_000);

  test("CM-03.7 a save after a change on the canvas has the text with that change, also when no editor shows it", async () => {
    const { client } = await shopClient();
    await client.request("dbml.close", {});
    const textEdits: unknown[] = [];
    client.on("dbml.edits", (payload) => textEdits.push(payload));
    const { matches } = await client.request("search", { query: "customers", limit: 1 });
    await client.request("apply", {
      label: "Rename table",
      merge_key: null,
      ops: [{ op: "table.update", id: matches[0]!.id, set: { name: "clients" } }],
    });
    const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
    client.close();
    const saved = JSON.parse(new TextDecoder().decode(bytes)) as { dbml_text: string };
    expect(saved.dbml_text).toBe(shopText.replaceAll("customers", "clients"));
    expect(textEdits).toEqual([]);
  }, 60_000);

  test("CM-05.5 a text with an error leaves the diagram and tells where it is", async () => {
    const { client, textRevision } = await shopClient();
    const heard: DbmlDiagnostic[][] = [];
    client.on("dbml.diagnostics", (payload) => heard.push(payload.diagnostics));
    const { errors } = await client.request("dbml.edit", {
      changes: [changeOf("customers.id", "clients.id")],
      editor_revision: textRevision,
    });
    const summary = await client.request("diagram.summary", {});
    client.close();
    expect(errors).toHaveLength(1);
    expect(shopText.slice(0, errors[0]!.from).endsWith("Ref: orders.customer_id > ")).toBe(true);
    expect(heard).toEqual([errors]);
    expect(summary).toMatchObject({ tables: 2, relationships: 1 });
  }, 60_000);

  test("CM-08.1 a layout is asked for beside a reading and comes back as changes of white space", async () => {
    const { client, textRevision } = await shopClient();
    const insert = "Table   paid{id int[pk] // 🛒\n}\n";
    const edited = await client.request("dbml.edit", {
      changes: [{ from: shopText.length, to: shopText.length, insert }],
      editor_revision: textRevision,
    });
    const layout = client.request("dbml.format", { editor_revision: edited.text_revision });
    const { matches } = await client.request("search", { query: "customers", limit: 1 });
    const { changes, text_revision } = await layout;
    expect(matches).toHaveLength(1);
    expect(text_revision).toBe(edited.text_revision);
    const formatted = await client.request("dbml.edit", {
      changes,
      editor_revision: text_revision,
    });
    expect(formatted.errors).toEqual([]);
    const { text } = await client.request("dbml.get", {});
    expect(text).toBe(`${shopText}Table paid {\n  id int [pk] // 🛒\n}\n`);

    const broken = await client.request("dbml.edit", {
      changes: [{ from: 0, to: 0, insert: "Tabel x {}\n" }],
      editor_revision: formatted.text_revision,
    });
    await expect(
      client.request("dbml.format", { editor_revision: broken.text_revision }),
    ).rejects.toThrow("Fix the errors to format the code.");
    client.close();
  }, 60_000);

  test("CM-09.2 a DBML text read into a new diagram is its code, comments and all", async () => {
    const client = startCoreWorker();
    await client.request("new", { name: "Link", dialect: "postgresql" });
    const rewritten: unknown[] = [];
    client.on("dbml.rewritten", (payload) => rewritten.push(payload));
    const linkText = `${shopText}\nTablePartial base {\n  created_at   timestamp\n}\n`;
    const bytes = new TextEncoder().encode(linkText).buffer as ArrayBuffer;
    const { import_id } = await client.request("import.parse", { bytes, format: "dbml" });
    await client.request("import.apply", { import_id, on_conflict: "keep_both" });
    const { text } = await client.request("dbml.get", {});
    client.close();
    expect(text).toBe(linkText);
    expect(rewritten).toEqual([]);
  }, 60_000);

  test("CM-02.4 a file of a newer app shows its text, and no edit is taken", async () => {
    const client = startCoreWorker();
    const file = new URL(
      "../../../../../packages/file-format/fixtures/newer/blog-version-9.dbts.json",
      import.meta.url,
    );
    const bytes = new Uint8Array(readFileSync(file)).buffer;
    expect(await client.request("open", { bytes })).toMatchObject({ read_only: true });
    const { text, text_revision: textRevision } = await client.request("dbml.get", {});
    expect(text).toContain("Table ");
    await expect(
      client.request("dbml.edit", {
        changes: [{ from: 0, to: 0, insert: "// Mine\n" }],
        editor_revision: textRevision,
      }),
    ).rejects.toThrow();
    expect((await client.request("dbml.get", {})).text).toBe(text);
    client.close();
  }, 60_000);

  test("CR-04.8 a reader that is stopped loses neither the text nor the diagram, and the next edit is read", async () => {
    const { client, textRevision } = await shopClient();
    const pageGlobal = globalThis as { importTimeLimitForTests?: number };
    // Large enough to be read for longer than the limit.
    const manyTables = Array.from(
      { length: 3000 },
      (_, index) => `Table table_${index} {\n  id int [pk]\n  name varchar(40)\n}\n`,
    ).join("\n");
    pageGlobal.importTimeLimitForTests = 1;
    try {
      await expect(
        client.request("dbml.edit", {
          changes: [{ from: shopText.length, to: shopText.length, insert: manyTables }],
          editor_revision: textRevision,
        }),
      ).rejects.toThrow("Reading the code took too long and was stopped");
    } finally {
      delete pageGlobal.importTimeLimitForTests;
    }
    expect(await client.request("diagram.summary", {})).toMatchObject({ tables: 2 });
    const kept = await client.request("dbml.get", {});
    expect(kept.text).toBe(shopText + manyTables);
    expect(await client.request("diagram.summary", {})).toMatchObject({ tables: 3002 });
    client.close();
  }, 60_000);
});
