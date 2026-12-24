// Opening a link that holds a schema with the real core in a worker; GitHub is answered here.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";
import { describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import type { FetchFunction } from "#lib/features/import-export/github-schema-files.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { TableCap } from "#lib/state/table-cap.ts";

import { openDiagramLink, type OpenedDiagramLink } from "./open-diagram-link.ts";
import { snapshotLinkOf } from "./snapshot-link.ts";

const readLinkFixture = (fileName: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(
        `../../../../../../packages/core-protocol/fixtures/link-patch/${fileName}`,
        import.meta.url,
      ),
      "utf8",
    ),
  );

const mysqlSql =
  "CREATE TABLE `users` (`id` int NOT NULL AUTO_INCREMENT, PRIMARY KEY (`id`)) ENGINE=InnoDB;";
const postgresqlSql = [
  "CREATE TABLE users (id bigserial PRIMARY KEY, profile jsonb);",
  "CREATE TABLE posts (id bigserial PRIMARY KEY, user_id bigint REFERENCES users (id));",
].join("\n");
const dbml =
  "Table users {\n  id int [pk]\n}\n\nTable posts {\n  user_id int [ref: > users.id]\n}\n";

/** Opens the address's link and checks that every core session it started was closed. */
async function open(
  addressEnd: string,
  githubFiles: Record<string, string> = {},
  maximumTables: number | null = null,
) {
  const sessions: { isClosed: boolean }[] = [];
  const fetchFile: FetchFunction = async (url) => {
    const path = new URL(url).pathname.slice(1);
    const text = githubFiles[path];
    return new Response(text ?? "", { status: text === undefined ? 404 : 200 });
  };
  const result = await openDiagramLink(new URL(`https://example.test/${addressEnd}`), {
    startSession: async () => {
      const session = new CoreSession(startCoreWorker());
      await session.start("test");
      session.tableCap = new TableCap(Promise.resolve(maximumTables));
      const record = { isClosed: false };
      sessions.push(record);
      const close = session.close.bind(session);
      session.close = () => {
        record.isClosed = true;
        close();
      };
      return session;
    },
    signal: new AbortController().signal,
    fetchFile,
  });
  expect(sessions.every((session) => session.isClosed)).toBe(true);
  return result;
}

async function openedBy(
  addressEnd: string,
  githubFiles: Record<string, string> = {},
): Promise<OpenedDiagramLink & { diagram: Diagram }> {
  const result = await open(addressEnd, githubFiles);
  if (!result.ok) {
    throw new Error(result.problem.message);
  }
  const read = readDiagramFile(result.opened.file.bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return { ...result.opened, diagram: read.diagram };
}

async function problemOf(addressEnd: string, githubFiles: Record<string, string> = {}) {
  const result = await open(addressEnd, githubFiles);
  if (result.ok) {
    throw new Error("the link opened a diagram");
  }
  return result.problem;
}

const patchHash = (changes: unknown) => `#patch=${encodeURIComponent(JSON.stringify(changes))}`;

/** The diagram's schema and layout with its ids numbered in the order the schema holds them. */
function withNumberedIds({ schema, layout }: Diagram): unknown {
  const numbers = new Map<string, string>();
  const collectIds = (value: unknown) => {
    if (typeof value !== "object" || value === null) {
      return;
    }
    if ("id" in value && typeof value.id === "string") {
      numbers.set(value.id, `id-${numbers.size + 1}`);
    }
    // The native core's test reads each object's fields by name, in the alphabet's order.
    for (const key of Object.keys(value).sort(Array.isArray(value) ? () => 0 : undefined)) {
      collectIds((value as Record<string, unknown>)[key]);
    }
  };
  [schema.tables, schema.relationships, schema.groups, schema.notes].forEach(collectIds);
  const text = [...numbers].reduce(
    (replaced, [id, number]) => replaced.replaceAll(`"${id}"`, `"${number}"`),
    JSON.stringify({ schema, layout }),
  );
  return JSON.parse(text);
}

const tableNames = (diagram: Diagram) => diagram.schema.tables.map((table) => table.name).sort();

describe("opening a link that holds a schema", () => {
  test("PG-04.1 SQL opens as a new diagram in the detected dialect, laid out", async () => {
    const { diagram, diagramId, file, notice, pendingImport } = await openedBy(
      `#ddl=${encodeURIComponent(postgresqlSql)}`,
    );
    expect(diagram.id).toBe(diagramId);
    expect(diagram.name).toBe("Untitled diagram");
    expect(diagram.dialect).toBe("postgresql");
    expect(tableNames(diagram)).toEqual(["posts", "users"]);
    const positions = Object.values(diagram.layout.tables).map(({ x, y }) => `${x},${y}`);
    expect(new Set(positions).size).toBe(2);
    expect(file).toMatchObject({ name: "Untitled diagram.dbts.json", handle: null });
    expect(file.openedLink?.reading?.stats).toMatchObject({ tables: 2, relationships: 1 });
    expect(notice).toBeNull();
    expect(pendingImport).toBeNull();
  });

  test("PG-04.1 ?driver= names the dialect, and an unknown one is detected with a notice", async () => {
    const ansiSql = encodeURIComponent("CREATE TABLE users (id int PRIMARY KEY);");
    const named = await openedBy(`?driver=sqlite#ddl=${ansiSql}`);
    expect(named.diagram.dialect).toBe("sqlite");
    expect(named.notice).toBeNull();

    const unknown = await openedBy(`?driver=oracle#ddl=${encodeURIComponent(postgresqlSql)}`);
    expect(unknown.diagram.dialect).toBe("postgresql");
    expect(unknown.notice).toContain('"oracle"');
  });

  test("PG-04.1 the reading keeps the skipped statements for the log", async () => {
    const sql = `${mysqlSql}\nCREATE VIEW user_ids AS SELECT id FROM users;`;
    const { file } = await openedBy(`#ddl=${encodeURIComponent(sql)}`);
    expect(file.openedLink?.reading?.skipped).toHaveLength(1);
    expect(file.openedLink?.reading?.skipped[0]?.line).toBe(2);
  });

  test("PG-04.2 DBML opens as a new diagram, in the dialect ?driver= names", async () => {
    const { diagram } = await openedBy(`?driver=pgsql#dbml=${encodeURIComponent(dbml)}`);
    expect(diagram.dialect).toBe("postgresql");
    expect(tableNames(diagram)).toEqual(["posts", "users"]);
    expect(diagram.schema.relationships).toHaveLength(1);
  });

  test("PG-04.2 a GitHub file opens as a diagram named after it", async () => {
    const address = encodeURIComponent("https://github.com/octocat/shop/blob/main/sql/shop.sql");
    const { diagram } = await openedBy(`#gh=${address}`, {
      "octocat/shop/main/sql/shop.sql": mysqlSql,
    });
    expect(diagram.name).toBe("shop");
    expect(tableNames(diagram)).toEqual(["users"]);
  });

  test("PG-04.2 a repository with one schema file opens it, with several it leaves the pick to the Import dialog", async () => {
    const repositoryAddress = "https://github.com/octocat/shop";
    const link = `?driver=pgsql#gh=${encodeURIComponent(repositoryAddress)}`;
    const structure = { "octocat/shop/HEAD/db/structure.sql": postgresqlSql };
    expect(tableNames((await openedBy(link, structure)).diagram)).toEqual(["posts", "users"]);

    const several = await openedBy(link, {
      ...structure,
      "octocat/shop/HEAD/database/schema/mysql-schema.sql": mysqlSql,
    });
    expect(several.pendingImport).toEqual({ file: null, githubAddress: repositoryAddress });
    expect(several.file.openedLink).toEqual({ reading: null });
    expect(several.diagram.dialect).toBe("postgresql");
    expect(several.diagram.schema.tables).toEqual([]);
  });

  test("PG-04.2 GitHub's problems have the import dialog's messages", async () => {
    expect((await problemOf("#gh=octocat%2Fshop")).message).toBe(
      "Enter a GitHub repository or file address",
    );
    const missingFile = encodeURIComponent("https://github.com/octocat/shop/blob/main/a.sql");
    expect((await problemOf(`#gh=${missingFile}`)).message).toContain("GitHub has no such file");
  });

  test("PG-04.5 a text that cannot be read says the line and column", async () => {
    const problem = await problemOf(
      `#dbml=${encodeURIComponent("Table users {\n  id int [pk\n}")}`,
    );
    expect(problem.message).toMatch(/^Line \d+, column \d+: /);
  });

  test("PG-04.5 a text with nothing to draw opens nothing and keeps what was skipped", async () => {
    const problem = await problemOf(`#ddl=${encodeURIComponent("DROP TABLE users;")}`);
    expect(problem.message).toBe("Nothing to import: no tables, groups or notes were found.");
  });

  test("PG-04.5 a wrong link says so", async () => {
    for (const hash of ["#other=x", "#ddl=x&dbml=y", "#ddl=%"]) {
      expect(await problemOf(hash)).toEqual({
        message: "This link could not be opened.",
        reading: null,
      });
    }
  });

  test("PG-04.3 a link with changes opens as a new diagram with new ids, like the native core", async () => {
    const { diagram, diagramId, file, notice, pendingImport } = await openedBy(
      patchHash(readLinkFixture("blog.link.json")),
    );
    expect(diagram.id).toBe(diagramId);
    expect(diagram.dialect).toBe("mysql");
    expect(withNumberedIds(diagram)).toEqual(readLinkFixture("blog.diagram.json"));
    expect(file.openedLink).toEqual({ reading: null });
    expect(notice).toBeNull();
    expect(pendingImport).toBeNull();
  });

  test("PG-04.3 ?driver= names the dialect, else it is MySQL, and a change can name the diagram", async () => {
    const link = patchHash({ ops: [{ op: "diagram.update", set: { name: "Shop" } }] });
    const named = await openedBy(`?driver=pgsql${link}`);
    expect(named.diagram).toMatchObject({ dialect: "postgresql", name: "Shop" });
    expect(named.file.name).toBe("Shop.dbts.json");
    const unknown = await openedBy(`?driver=oracle${link}`);
    expect(unknown.diagram.dialect).toBe("mysql");
    expect(unknown.notice).toContain("the diagram is for MySQL");
  });

  test("PG-04.3 a failing change is told by its place and the core's reason", async () => {
    const usersTable = { op: "table.add", table: { id: "users", name: "users" } };
    const column = { op: "column.add", table_id: "posts", column: { id: "title", name: "title" } };
    expect(await problemOf(patchHash({ ops: [usersTable, column] }))).toEqual({
      message: "Change 2 could not be made: Table posts does not exist",
      reading: null,
    });
    expect((await problemOf(patchHash({ ops: [usersTable, { op: "table.paint" }] }))).message).toBe(
      "Change 2 could not be made: Unknown operation table.paint",
    );
  });

  test("PG-04.6 a text over the import limit is refused with its message", async () => {
    const problem = await problemOf(`#ddl=${"x".repeat(10 * 1024 * 1024 + 1)}`);
    expect(problem.message).toBe("The input is over the 10 MB import limit");
  });
});

describe("opening a snapshot link", () => {
  const readDiagramFixture = (path: string): ArrayBuffer =>
    new Uint8Array(readFileSync(new URL(`../../../../../../packages/${path}`, import.meta.url)))
      .buffer;
  const snapshotAddressEnd = async (document: ArrayBuffer) =>
    new URL((await snapshotLinkOf(document, "https://example.test/"))!).hash;
  const parsed = (bytes: ArrayBuffer) =>
    JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;

  test.each([
    "file-format/fixtures/valid/every-field.dbts.json",
    "file-format/fixtures/valid/dbml-text.dbts.json",
    "file-format/fixtures/valid/empty.dbts.json",
    "file-format/fixtures/upgrade/blog-version-1.dbts.json",
    "file-format/fixtures/newer/blog-version-8.dbts.json",
  ])("PG-07.1 %s opens as a new diagram that differs only in its id", async (path) => {
    const document = readDiagramFixture(path);
    const result = await open(await snapshotAddressEnd(document));
    if (!result.ok) {
      throw new Error(result.problem.message);
    }
    const { diagramId, file, notice, pendingImport } = result.opened;
    const shared = parsed(document);
    expect(diagramId).not.toBe(shared.id);
    expect(parsed(file.bytes)).toEqual({ ...shared, id: diagramId });
    expect(file).toMatchObject({ handle: null, stamp: null, openedLink: { reading: null } });
    expect([notice, pendingImport]).toEqual([null, null]);
  });

  test("PG-07.1 the same link opened twice gives two diagrams", async () => {
    const addressEnd = await snapshotAddressEnd(
      readDiagramFixture("file-format/fixtures/valid/blog.dbts.json"),
    );
    const [first, second] = [await openedBy(addressEnd), await openedBy(addressEnd)];
    expect(first.diagramId).not.toBe(second.diagramId);
    expect(first.file.name).toBe("Blog.dbts.json");
  });

  test("PG-07.1 a link that was cut or holds no diagram says so and opens nothing", async () => {
    const whole = await snapshotAddressEnd(
      readDiagramFixture("file-format/fixtures/valid/blog.dbts.json"),
    );
    const noDiagram = await snapshotAddressEnd(
      new TextEncoder().encode('{"format":"other"}').buffer as ArrayBuffer,
    );
    for (const addressEnd of [whole.slice(0, -20), "#snapshot=not*base64", noDiagram]) {
      expect(await open(addressEnd)).toEqual({
        ok: false,
        problem: {
          message:
            "This link could not be opened. Part of it may be missing: copy the whole link and try again.",
          reading: null,
        },
      });
    }
  });

  test("PG-02.3 a snapshot with more tables than the playground allows opens nothing", async () => {
    const addressEnd = await snapshotAddressEnd(
      readDiagramFixture("file-format/fixtures/valid/blog.dbts.json"),
    );
    const result = await open(addressEnd, {}, 1);
    expect(result).toMatchObject({
      ok: false,
      problem: { message: expect.stringContaining("This instance allows 1 table") as string },
    });
  });
});
