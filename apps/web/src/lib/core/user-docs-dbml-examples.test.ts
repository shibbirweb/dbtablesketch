// The DBML in the user docs (`docs/wiki/`), read by the parser the app uses: every example has to
// be right as it stands, without an error or a notice.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vitest";

import { startCoreWorker } from "./start-core-worker";

const wikiFolder = fileURLToPath(new URL("../../../../../docs/wiki/", import.meta.url));
const dbmlPage = "reference/dbml.md";

type Example = { page: string; line: number; text: string };

/** The `dbml` code blocks of a page, without the indentation of a list they stand in. */
function dbmlExamples(page: string): Example[] {
  const source = readFileSync(`${wikiFolder}${page}`, "utf8");
  return [...source.matchAll(/^( *)```dbml\n([\s\S]*?)^ *```$/gm)].map((block) => ({
    page,
    line: source.slice(0, block.index).split("\n").length,
    text: block[2]!
      .split("\n")
      .map((line) => (line.startsWith(block[1]!) ? line.slice(block[1]!.length) : line))
      .join("\n"),
  }));
}

const examples = readdirSync(wikiFolder, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".md"))
  .toSorted()
  .flatMap(dbmlExamples);

describe("the DBML examples of the user docs", () => {
  test("WS-03.4 the DBML page has examples to read", () => {
    expect(examples.filter(({ page }) => page === dbmlPage).length).toBeGreaterThan(10);
  });

  test.each(examples)(
    "WS-03.4 the example at $page:$line is read without an error or a notice",
    async ({ text }) => {
      const client = startCoreWorker();
      try {
        await client.request("new", { name: "Docs", dialect: "postgresql" });
        const written = await client.request("dbml.get", {});
        await client.request("dbml.edit", {
          // In the place of the comment with the syntax (CM-14.1).
          changes: [{ from: 0, to: written.text.length, insert: text }],
          editor_revision: written.text_revision,
        });
        const read = await client.request("dbml.get", {});
        expect(read.text).toBe(text);
        expect(read.diagnostics?.map(({ message }) => message)).toEqual([]);
        const summary = await client.request("diagram.summary", {});
        const tableCount = text.match(/^Table /gm)?.length ?? 0;
        expect(summary.tables).toBe(tableCount);
      } finally {
        client.close();
      }
    },
    60_000,
  );
});
