// Import and export (09-core-interface.md, Import and Export): parse, apply and discard, name
// clashes and undo, SQL DDL with its import log, the size limit, progress and cancel, `open` of
// SQL, and export per format with its scope, including from a read-only diagram.
import type { ExportFormat, RequestResult } from "../../src/index";
import { expect, type ConformanceSession } from "../conformance-session";
import {
  blogDiagram,
  blogDiagramFromNewerVersion,
  decodeDocument,
  encodeDocument,
  sameJson,
  withoutMeta,
} from "../documents";
import type { ConformanceCheck } from "./conformance-check";

function textBytes(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** A small PostgreSQL schema with a foreign key, a view to skip and an option to warn about. */
const librarySql = [
  "CREATE TABLE authors (",
  "  id integer PRIMARY KEY,",
  "  name varchar(100) NOT NULL",
  ");",
  "CREATE TABLE books (",
  "  id integer PRIMARY KEY,",
  "  author_id integer REFERENCES authors (id) ON DELETE CASCADE,",
  "  title text NOT NULL DEFAULT 'untitled'::text",
  ");",
  "CREATE VIEW book_titles AS SELECT title FROM books;",
  "CREATE TABLE copies (id integer PRIMARY KEY) INHERITS (books);",
].join("\n");

/** A small Rails schema with an extension to skip, an index and a foreign key. */
const libraryRailsSchema = [
  "ActiveRecord::Schema[8.1].define(version: 2026_12_23_000000) do",
  '  enable_extension "plpgsql"',
  '  create_table "authors", force: :cascade do |t|',
  '    t.string "name", null: false',
  '    t.index ["name"], name: "index_authors_on_name", unique: true',
  "  end",
  '  create_table "books", force: :cascade do |t|',
  '    t.bigint "author_id"',
  "  end",
  '  add_foreign_key "books", "authors", on_delete: :cascade',
  "end",
].join("\n");

/** A small DBML text. */
const libraryDbml = [
  "// The library",
  "Table authors {",
  "  id integer [pk]",
  "  name varchar(100) [not null]",
  "}",
  "",
  "Table books {",
  "  id integer [pk]",
  "}",
].join("\n");

/** Waits a few event loop turns for the first `progress` event. */
async function firstProgress(session: ConformanceSession) {
  for (let turn = 0; turn < 500; turn += 1) {
    const [progress] = session.events("progress");
    if (progress) {
      return progress;
    }
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  return undefined;
}

export const importExportChecks: ConformanceCheck[] = [
  {
    name: "import.parse of our JSON lists counts and clashing names and changes nothing; import.apply with keep_both adds renamed copies beside the diagram as one undo step",
    requires: [
      "open",
      "open:dbtablesketch",
      "serialize",
      "import.parse",
      "import.apply",
      "import:dbtablesketch",
      "undo",
    ],
    covers: { requests: ["import.parse", "import.apply", "undo"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const before = await session.document();
      const parsed = await session.call("import.parse", { bytes: encodeDocument(blogDiagram()) });
      expect(parsed.format === "dbtablesketch", `format is ${parsed.format}`);
      expect(
        parsed.stats.tables === 2 && parsed.stats.relationships === 1 && parsed.stats.columns === 4,
        `stats are ${JSON.stringify(parsed.stats)}`,
      );
      expect(
        sameJson([...parsed.conflicts].sort(), ["posts", "users"]),
        `conflicts are ${parsed.conflicts}`,
      );
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(before)),
        "parsing changed the diagram",
      );
      const applied = await session.call("import.apply", {
        import_id: parsed.import_id,
        on_conflict: "keep_both",
      });
      const after = await session.document();
      const names = after.schema.tables
        .map((table) => table.name)
        .sort()
        .join(",");
      expect(names === "posts,posts_copy,users,users_copy", `tables are ${names}`);
      expect(applied.created_ids.length > 0, "import.apply reported no created ids");
      const right = Math.max(
        ...before.schema.tables.map(
          (table) => before.layout.tables[table.id]!.x + before.layout.tables[table.id]!.width,
        ),
      );
      const copy = after.schema.tables.find((table) => table.name === "users_copy")!;
      expect(
        after.layout.tables[copy.id]!.x > right,
        "the import was not placed beside the diagram",
      );
      await session.call("undo", {});
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(before)),
        "one undo did not take the whole import back",
      );
    },
  },
  {
    name: "import.apply with override replaces the clashing tables and keeps the others",
    requires: [
      "open",
      "open:dbtablesketch",
      "serialize",
      "import.parse",
      "import.apply",
      "import:dbtablesketch",
      "clipboard.copy",
    ],
    covers: { requests: ["import.apply"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const users = blogDiagram();
      users.schema.tables = users.schema.tables.filter((table) => table.id === "t-users");
      users.schema.tables[0]!.comment = "imported";
      users.schema.relationships = [];
      users.layout.tables = { "t-users": users.layout.tables["t-users"]! };
      const parsed = await session.call("import.parse", { bytes: encodeDocument(users) });
      await session.call("import.apply", { import_id: parsed.import_id, on_conflict: "override" });
      const after = await session.document();
      const names = after.schema.tables
        .map((table) => table.name)
        .sort()
        .join(",");
      expect(names === "posts,users", `tables are ${names}`);
      expect(
        after.schema.tables.find((table) => table.name === "users")?.comment === "imported",
        "the existing users table was not replaced",
      );
    },
  },
  {
    name: "import.discard forgets a parsed import; an unknown import id fails with not_found",
    requires: ["new", "import.parse", "import.apply", "import.discard", "import:dbtablesketch"],
    covers: { requests: ["import.discard"], errors: ["not_found"] },
    async run(session) {
      await session.call("new", { name: "Empty", dialect: "postgresql" });
      const parsed = await session.call("import.parse", { bytes: encodeDocument(blogDiagram()) });
      await session.call("import.discard", { import_id: parsed.import_id });
      await session.refuse(
        "import.apply",
        { import_id: parsed.import_id, on_conflict: "keep_both" },
        "not_found",
      );
      await session.refuse("import.discard", { import_id: parsed.import_id }, "not_found");
    },
  },
  {
    name: "import.parse reads SQL DDL: dialect, counts, warnings and skipped statements with line numbers",
    requires: ["new", "serialize", "import.parse", "import.apply", "import:sql"],
    covers: { requests: ["import.parse", "import.apply"] },
    async run(session) {
      await session.call("new", { name: "Library", dialect: "postgresql" });
      const parsed = await session.call("import.parse", { bytes: textBytes(librarySql) });
      expect(
        parsed.format === "sql" && parsed.dialect === "postgresql",
        `read as ${parsed.format} ${parsed.dialect}`,
      );
      expect(
        parsed.stats.tables === 3 && parsed.stats.relationships === 1,
        `stats are ${JSON.stringify(parsed.stats)}`,
      );
      expect(
        parsed.skipped.length === 1 && parsed.skipped[0]!.line === 10,
        `skipped ${JSON.stringify(parsed.skipped)}`,
      );
      expect(
        parsed.warnings.some((warning) => warning.line === 11),
        `warnings ${JSON.stringify(parsed.warnings)}`,
      );
      await session.call("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
      const document = await session.document();
      const books = document.schema.tables.find((table) => table.name === "books");
      const title = books?.columns.find((column) => column.name === "title");
      expect(
        title?.nullable === false && sameJson(title.default, { kind: "string", value: "untitled" }),
        `books.title is ${JSON.stringify(title)}`,
      );
      expect(
        document.schema.relationships[0]?.on_delete === "cascade",
        "the foreign key was not imported",
      );
    },
  },
  {
    name: "import.parse detects a Rails schema.rb: dialect, counts and skipped calls; Ruby it cannot follow fails with parse_error and its place",
    requires: ["new", "serialize", "import.parse", "import.apply", "import:rails"],
    covers: { requests: ["import.parse", "import.apply"], errors: ["parse_error"] },
    async run(session) {
      await session.call("new", { name: "Library", dialect: "mysql" });
      const parsed = await session.call("import.parse", { bytes: textBytes(libraryRailsSchema) });
      expect(
        parsed.format === "rails" && parsed.dialect === "postgresql",
        `read as ${parsed.format} ${parsed.dialect}`,
      );
      const { tables, columns, relationships, indexes } = parsed.stats;
      expect(
        tables === 2 && columns === 4 && relationships === 1 && indexes === 1,
        `stats are ${JSON.stringify(parsed.stats)}`,
      );
      expect(
        parsed.skipped.length === 1 && parsed.skipped[0]!.line === 2,
        `skipped ${JSON.stringify(parsed.skipped)}`,
      );
      await session.call("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
      const document = await session.document();
      expect(
        document.schema.relationships[0]?.on_delete === "cascade",
        "the foreign key was not imported",
      );
      const withoutEnd = libraryRailsSchema.slice(0, -"\nend".length);
      const failure = await session.refuse(
        "import.parse",
        { bytes: textBytes(withoutEnd) },
        "parse_error",
      );
      expect(
        failure.details?.line === 1 && typeof failure.details.column === "number",
        `the failure is ${JSON.stringify(failure)}`,
      );
    },
  },
  {
    name: "import.parse detects DBML and reads its tables in the diagram's dialect",
    requires: ["new", "serialize", "import.parse", "import.apply", "import:dbml"],
    covers: { requests: ["import.parse", "import.apply"] },
    async run(session) {
      await session.call("new", { name: "Library", dialect: "sqlite" });
      const parsed = await session.call("import.parse", { bytes: textBytes(libraryDbml) });
      expect(
        parsed.format === "dbml" && parsed.dialect === "sqlite",
        `read as ${parsed.format} ${parsed.dialect}`,
      );
      expect(
        parsed.stats.tables === 2 && parsed.stats.columns === 3,
        `stats are ${JSON.stringify(parsed.stats)}`,
      );
      await session.call("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
      const document = await session.document();
      expect(
        sameJson(
          document.schema.tables.map((table) => table.name),
          ["authors", "books"],
        ),
        "the tables were not imported",
      );
    },
  },
  {
    name: "an input over the size limit is refused with too_large before parsing",
    requires: ["new", "import.parse"],
    covers: { requests: ["import.parse"], errors: ["too_large"] },
    async run(session) {
      await session.call("new", { name: "Empty", dialect: "mysql" });
      session.clearMessages();
      await session.refuse(
        "import.parse",
        { bytes: new ArrayBuffer(10 * 1024 * 1024 + 1) },
        "too_large",
      );
      expect(session.events("progress").length === 0, "a refused input still started a job");
    },
  },
  {
    name: "a running import reports progress with a job id; cancel stops it with cancelled; cancel of an unknown job fails with not_found",
    requires: ["new", "import.parse", "import:sql", "cancel"],
    covers: { requests: ["cancel", "import.parse"], errors: ["cancelled", "not_found"] },
    async run(session) {
      await session.call("new", { name: "Big", dialect: "mysql" });
      const statements: string[] = [];
      for (let index = 0; index < 60_000; index += 1) {
        statements.push(`CREATE TABLE t${index} (id int PRIMARY KEY, name varchar(50) NOT NULL);`);
      }
      session.clearMessages();
      const parsing = session.send("import.parse", { bytes: textBytes(statements.join("\n")) });
      const progress = await firstProgress(session);
      expect(progress !== undefined, "the import reported no progress");
      expect(
        progress.label.length > 0 && progress.total > 0,
        `progress is ${JSON.stringify(progress)}`,
      );
      await session.call("cancel", { job_id: progress.job_id });
      const reply = await parsing;
      expect(
        !reply.ok && reply.error.code === "cancelled",
        `the cancelled import answered ${JSON.stringify(reply).slice(0, 200)}`,
      );
      await session.refuse("cancel", { job_id: progress.job_id }, "not_found");
    },
  },
  {
    name: "a read-only diagram parses imports but refuses import.apply with unsupported; it exports as SQL, not as JSON that would drop its newer fields",
    requires: [
      "open",
      "open:dbtablesketch",
      "import.parse",
      "import.apply",
      "import:dbtablesketch",
      "export",
      "export:json",
      "export:sql",
    ],
    covers: { requests: ["import.apply", "export"], errors: ["unsupported"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagramFromNewerVersion()) });
      const parsed = await session.call("import.parse", { bytes: encodeDocument(blogDiagram()) });
      await session.refuse(
        "import.apply",
        { import_id: parsed.import_id, on_conflict: "keep_both" },
        "unsupported",
      );
      const exported = await session.call("export", { format: "sql", scope: "all", options: {} });
      expect(
        new TextDecoder().decode(exported.bytes).includes("CREATE TABLE posts"),
        "the read-only diagram did not export as SQL",
      );
      await session.refuse("export", { format: "json", scope: "all", options: {} }, "unsupported");
    },
  },
  {
    name: "open reads SQL into a new diagram in the detected dialect, with the import log as warnings",
    requires: ["open", "open:sql", "diagram.summary"],
    covers: { requests: ["open"] },
    async run(session) {
      const opened = await session.call("open", { bytes: textBytes(librarySql), name: "Library" });
      expect(!opened.read_only, "an opened SQL file is read-only");
      expect(
        opened.warnings.some((warning) => warning.includes("CREATE VIEW book_titles")),
        `warnings are ${JSON.stringify(opened.warnings)}`,
      );
      const summary = await session.call("diagram.summary", {});
      expect(
        summary.name === "Library" && summary.dialect === "postgresql" && summary.tables === 3,
        `summary is ${JSON.stringify(summary)}`,
      );
    },
  },
  {
    name: "export json writes the document that opens as the same diagram; sql writes DDL; a format the core lacks fails with unsupported",
    requires: [
      "hello",
      "open",
      "open:dbtablesketch",
      "serialize",
      "export",
      "export:json",
      "export:sql",
    ],
    covers: { requests: ["export"], errors: ["unsupported"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const saved = await session.document();
      const json = await session.call("export", { format: "json", scope: "all", options: {} });
      expect(json.filename.endsWith(".dbts.json"), `json file name is ${json.filename}`);
      await session.call("open", { bytes: json.bytes });
      expect(
        sameJson(await session.document(), saved),
        "the exported JSON opened as another diagram",
      );
      const sql = await session.call("export", { format: "sql", scope: "all", options: {} });
      const text = new TextDecoder().decode(sql.bytes);
      expect(
        text.includes("CREATE TABLE users") && text.includes("FOREIGN KEY"),
        `the SQL was:\n${text}`,
      );
      const hello: RequestResult<"hello"> = await session.call("hello", {
        client_version: "conformance",
      });
      const allFormats: ExportFormat[] = [
        "sql",
        "laravel",
        "laravel_blueprint",
        "adonis",
        "json",
        "dbml",
        "markdown_ai",
      ];
      const missing = allFormats.find((format) => !hello.capabilities.includes(`export:${format}`));
      if (missing) {
        await session.refuse(
          "export",
          { format: missing, scope: "all", options: {} },
          "unsupported",
        );
      }
    },
  },
  {
    name: "export of some tables leaves out relationships to tables outside the scope; an unknown id fails with not_found",
    requires: ["open", "open:dbtablesketch", "export", "export:json"],
    covers: { requests: ["export"], errors: ["not_found"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const exported = await session.call("export", {
        format: "json",
        scope: { ids: ["t-posts"] },
        options: {},
      });
      const document = decodeDocument(exported.bytes);
      expect(
        document.schema.tables.map((table) => table.name).join(",") === "posts" &&
          document.schema.relationships.length === 0,
        `the scoped export holds ${JSON.stringify(document.schema.tables.map((table) => table.name))}`,
      );
      await session.refuse(
        "export",
        { format: "json", scope: { ids: ["t-missing"] }, options: {} },
        "not_found",
      );
    },
  },
];
