// Markdown for AI (EX-10), through messages, read back with a Markdown parser that knows tables.
// The Rust core answers the same bytes (the shared export fixtures, export-fixtures.test.ts).
import { readFileSync, readdirSync } from "node:fs";

import type { Diagram, Scope } from "@dbtablesketch/core-protocol";
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import type { Root, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { toString } from "mdast-util-to-string";
import { gfmTable } from "micromark-extension-gfm-table";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import { markdownHardDiagram } from "./markdown-ai-hard-cases";

const fixturesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/",
  import.meta.url,
);

function readJson<Content>(path: string): Content {
  return JSON.parse(readFileSync(new URL(path, fixturesFolder), "utf8")) as Content;
}

async function exportMarkdown(document: Diagram, scope: Scope = "all") {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(document) });
  const exported = await client.request("export", { format: "markdown_ai", scope, options: {} });
  client.close();
  return { ...exported, text: new TextDecoder().decode(exported.bytes) };
}

function parseMarkdown(text: string): Root {
  return fromMarkdown(text, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
}

function headingsOf(root: Root, depth: number): string[] {
  return root.children
    .filter((node) => node.type === "heading" && node.depth === depth)
    .map((node) => toString(node));
}

/** The blocks between a heading and the next one of the same depth or above. */
function blocksUnder(root: Root, heading: string): RootContent[] {
  const start = root.children.findIndex(
    (node) => node.type === "heading" && toString(node) === heading,
  );
  const startNode = root.children[start];
  if (startNode?.type !== "heading") {
    throw new Error(`no heading ${heading}`);
  }
  const rest = root.children.slice(start + 1);
  const end = rest.findIndex((node) => node.type === "heading" && node.depth <= startNode.depth);
  return end === -1 ? rest : rest.slice(0, end);
}

/** The rows of the table under a heading, without the head, each cell as its text. */
function rowsUnder(root: Root, heading: string): string[][] {
  return blocksUnder(root, heading)
    .flatMap((node) => (node.type === "table" ? node.children.slice(1) : []))
    .map((row) => row.children.map((cell) => toString(cell)));
}

function listLinesUnder(root: Root, heading: string): string[] {
  return blocksUnder(root, heading).flatMap((node) =>
    node.type === "list" ? node.children.map((line) => toString(line)) : [],
  );
}

function sectionText(text: string, title: string): string {
  return text.split(/^## /m).find((section) => section.startsWith(`${title}\n`)) ?? "";
}

const onlineShops = ["mysql", "mariadb", "postgresql", "sqlite"] as const;

describe("Markdown for AI", () => {
  test("EX-10.1 downloads <diagram>-for-ai.md with the name, the dialect and the sections in order, leaving out empty ones", async () => {
    const everyField = await exportMarkdown(
      JSON.parse(
        readFileSync(
          new URL("../../file-format/fixtures/valid/every-field.dbts.json", fixturesFolder),
          "utf8",
        ),
      ) as Diagram,
    );
    expect([everyField.filename, everyField.mime]).toEqual([
      "Shop- every field-for-ai.md",
      "text/markdown",
    ]);
    expect(everyField.text).toMatch(/^# Shop: every field\n\nDatabase: PostgreSQL\n\n/);
    expect(everyField.text).toMatch(/[^\n]\n$/);
    expect(headingsOf(parseMarkdown(everyField.text), 2)).toEqual([
      "Tables",
      "Relationships",
      "Enums",
      "Groups",
      "Notes",
    ]);
    const hard = markdownHardDiagram();
    const empty = await exportMarkdown({
      ...hard,
      schema: { schemas: [], enums: [], tables: [], relationships: [], groups: [], notes: [] },
      layout: { tables: {}, groups: {}, notes: {}, relationships: {} },
    });
    expect(empty.text).toBe("# Hard \\* text \\#\n\nDatabase: MySQL\n");
  });

  test("EX-10.2 a Markdown parser reads every table of the golden files back, row by row", async () => {
    let tableCount = 0;
    for (const dialect of onlineShops) {
      const document = readJson<Diagram>(`online-shop/${dialect}.dbts.json`);
      const golden = readJson<{ scope: Scope; text: string }[]>(
        `export/online-shop-${dialect}.json`,
      ).find((entry) => entry.scope === "all");
      const root = parseMarkdown(golden!.text);
      expect(headingsOf(root, 1)).toEqual([document.name]);
      for (const table of document.schema.tables) {
        const rows = rowsUnder(root, table.name);
        expect(rows.map((cells) => cells.length)).toEqual(table.columns.map(() => 6));
        expect(rows.map((cells) => [cells[0], cells[2], cells[5]])).toEqual(
          table.columns.map((column) => [
            column.name,
            column.nullable ? "yes" : "no",
            column.comment,
          ]),
        );
        tableCount += 1;
      }
    }
    expect(tableCount).toBe(68);
  });

  test("EX-10.2 pipes, backslashes, backticks, HTML, stars and line breaks come back as they were", async () => {
    const { text } = await exportMarkdown(markdownHardDiagram());
    const root = parseMarkdown(text);
    expect(headingsOf(root, 1)).toEqual(["Hard * text #"]);
    expect(rowsUnder(root, "# hard_ #")).toEqual([
      ["a|b", "int", "no", "", "", "one | two \\| three \\"],
      ["*star* _edge_ mid_word", "int", "no", "", "", "**bold** ~~gone~~ __init__"],
      ["`tick`", "int", "no", "", "", "``two`` & `one`"],
      ["<b>bold</b>", "int", "no", "", "", "&amp; &#35; R&D <!-- note -->"],
      ["[x](y)", "int", "no", "", "", "![image](z) # 1. - +"],
      ["two<br>lines", "int", "no", "", "", "first<br>second<br>third<br><br>last"],
      ["amount", "decimal(10, 2) unsigned", "no", "1.5", "", ""],
      ["choice", "enum('a|b', 'it''s', '`')", "yes", "'it''s a|b'", "", ""],
      ["pattern", "int", "no", "'^(a\\|b)`*$'", "", ""],
      ["ticks", "int", "no", "`a` + 1", "UK, FK -> # hard_ #.a|b", ""],
    ]);
    // The comment is plain paragraphs: no list, heading, quote or table of its own.
    const blocks = blocksUnder(root, "# hard_ #");
    expect(blocks.map((block) => block.type)).toEqual([
      "paragraph",
      "paragraph",
      "table",
      "paragraph",
      "list",
    ]);
    expect(toString(blocks[0])).toBe("1. not a list\n- nor this\n===\n| a | b |\n| - | - |\n:-|-:");
    expect(toString(blocks[1])).toBe("> quote\n#");
    expect(listLinesUnder(root, "# hard_ #")).toEqual([
      "pattern <> '`' || '``'",
      "- amount_: amount > 0",
    ]);
  });

  test("EX-10.2 a table's heading has its schema, its keys are marked and its indexes are list lines", async () => {
    const { text } = await exportMarkdown(markdownHardDiagram());
    const root = parseMarkdown(text);
    expect(rowsUnder(root, "sales.lines").map((cells) => cells[4])).toEqual([
      "PK, FK -> sales.orders.id",
      "PK, FK -> sales.orders.shop_id",
      "FK -> sales.lines.order_id",
    ]);
    expect(rowsUnder(root, "sales.orders").map((cells) => [cells[3], cells[4]])).toEqual([
      ["auto increment", "PK"],
      ["", "PK"],
      ["", ""],
    ]);
    expect(listLinesUnder(root, "sales.orders")).toEqual([
      "orders_email_expression_unique: unique, btree, on email(10) desc, (lower(`email`)). Finds an address<br>fast",
    ]);
    expect(toString(blocksUnder(root, "archive.lines")[0])).toBe("This table has no columns.");
  });

  test("EX-10.3 relationships, enums, groups and notes are one line or text each", async () => {
    const { text } = await exportMarkdown(markdownHardDiagram());
    expect(sectionText(text, "Relationships")).toBe(
      [
        "Relationships",
        "",
        "- \\# hard\\_ #.a|b -> sales.orders.email (many to many)",
        "- \\# hard\\_ #.ticks -> \\# hard\\_ #.a|b (many to one)",
        "- fk_lines_orders: sales.lines.(order_id, shop_id) -> sales.orders.(id, shop_id) (many to one, on delete cascade). Both<br>columns",
        "- sales.lines.parent -> sales.lines.order_id (one to one, on delete set null, on update no action)",
        "",
        "",
      ].join("\n"),
    );
    const root = parseMarkdown(text);
    expect(listLinesUnder(root, "Enums")).toEqual([
      "undecided (no values). Later",
      "sales.state: new, *paid* (Money<br>in)",
    ]);
    expect(listLinesUnder(root, "Groups")).toEqual([
      "- Hard: # hard_ #, \u{1f600}",
      "Sales: sales.lines, sales.orders. What was sold",
    ]);
    expect(blocksUnder(root, "Notes").map((block) => toString(block))).toEqual([
      "Note 1",
      "Steps:",
      "1. one\n+ two\n~~~\n<div>",
    ]);
  });

  test("EX-10.4 tables are sorted by schema, then name, in UTF-16 order", async () => {
    const { text } = await exportMarkdown(markdownHardDiagram());
    expect(headingsOf(parseMarkdown(text), 3).slice(0, 6)).toEqual([
      "# hard_ #",
      "\u{1f600}",
      "\ufb00",
      "archive.lines",
      "sales.lines",
      "sales.orders",
    ]);
  });

  test("EX-10.4 moving tables, changing colors and shuffling the document give the same bytes", async () => {
    for (const document of [
      readJson<Diagram>("online-shop/postgresql.dbts.json"),
      markdownHardDiagram(),
    ]) {
      const { schema, layout } = document;
      const changed: Diagram = {
        ...document,
        schema: {
          ...schema,
          schemas: schema.schemas.toReversed(),
          enums: schema.enums.toReversed(),
          tables: schema.tables.toReversed().map((table) => ({ ...table, color: "#123456" })),
          relationships: schema.relationships
            .toReversed()
            .map((relationship) => ({ ...relationship, color: "#654321" })),
          groups: schema.groups.toReversed().map((group) => ({ ...group, color: "#abcdef" })),
        },
        layout: {
          ...layout,
          tables: Object.fromEntries(
            Object.entries(layout.tables).map(([tableId, table]) => [
              tableId,
              { ...table, x: table.y + 40, y: table.x - 80, collapsed: true },
            ]),
          ),
        },
      };
      expect((await exportMarkdown(changed)).text).toBe((await exportMarkdown(document)).text);
    }
  });

  test("EX-10.4 every dialect of the online shop has its golden file", () => {
    const goldenFiles = readdirSync(new URL("export/", fixturesFolder));
    for (const dialect of onlineShops) {
      expect(goldenFiles).toContain(`online-shop-${dialect}.json`);
    }
  });

  test("EX-10.5 a scope exports its tables, what is between them, their enums and their groups", async () => {
    const document = readJson<Diagram>("online-shop/postgresql.dbts.json");
    const { text } = await exportMarkdown(document, { ids: ["payments", "orders"] });
    const root = parseMarkdown(text);
    expect(headingsOf(root, 2)).toEqual(["Tables", "Relationships", "Enums", "Groups"]);
    expect(headingsOf(root, 3)).toEqual(["orders", "payments"]);
    expect(listLinesUnder(root, "Relationships")).toEqual([
      "payments.order_id -> orders.id (many to one, on delete restrict)",
    ]);
    expect(listLinesUnder(root, "Enums")).toEqual(["payment_method: card, bank_transfer, wallet"]);
    // The Sales group holds order_items too, which the scope leaves out.
    expect(listLinesUnder(root, "Groups")).toEqual(["Sales: orders"]);
    const keys = rowsUnder(root, "payments").map((cells) => cells[4]);
    expect(keys.slice(0, 3)).toEqual([
      "PK",
      "FK -> orders.id",
      "FK -> coupons.id (not in this export)",
    ]);
    const group = await exportMarkdown(document, { ids: ["sales"] });
    expect(headingsOf(parseMarkdown(group.text), 3)).toEqual(["order_items", "orders"]);
  });
});
