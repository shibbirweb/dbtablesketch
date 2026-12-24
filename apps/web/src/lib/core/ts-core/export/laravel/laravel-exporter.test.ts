// The Laravel migrations (EX-03.1, EX-03.3, EX-03.4, EX-03.6): the shared golden files both cores
// must match, the names and order of the files, and what stands in them.
// `WRITE_EXPORT_FILES_FIXTURES=1` rewrites the golden files and the hard cases' diagrams.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Diagram, Scope } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../../core-client";
import { createTypescriptCore } from "../../index";
import { checkExportFilesFixture } from "../export-files-fixtures";
import { scopedDocument } from "../export-scope";
import type { ExportedFile } from "../exporter";
import { columnOf, indexOf, relationshipOf, tableOf, typeOf } from "../sqlite-hard-cases";
import { zipOf } from "../zip-file";
import { laravelExporter } from "./laravel-exporter";
import { laravelHardCaseDialects, laravelHardCases } from "./laravel-hard-cases";
import { databaseStatement } from "./migration-file";

/** 2026-12-23 23:59:58 UTC, so the files' times pass midnight. */
const exportedAt = Date.UTC(2026, 11, 23, 23, 59, 58);

const onlineShopFolder = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/online-shop/",
  import.meta.url,
);

function onlineShop(dialect: string): Diagram {
  return JSON.parse(
    readFileSync(new URL(`${dialect}.dbts.json`, onlineShopFolder), "utf8"),
  ) as Diagram;
}

function migrationsOf(document: Diagram, scope: Scope = "all"): ExportedFile[] {
  const { content } = laravelExporter.write({
    document: scopedDocument(document, scope),
    wholeDocument: document,
    options: {},
    exportedAt,
  });
  if (typeof content === "string") {
    throw new Error("the migrations are several files");
  }
  return [...content];
}

const twoTables: Scope = { ids: ["orders", "order_items"] };

const goldenCases: { name: string; document: Diagram; scope: Scope }[] = [
  ...laravelHardCaseDialects.flatMap((dialect) => [
    { name: `online-shop-${dialect}`, document: onlineShop(dialect), scope: "all" as const },
    { name: `hard-cases-${dialect}`, document: laravelHardCases(dialect), scope: "all" as const },
  ]),
  { name: "two-tables-mysql", document: onlineShop("mysql"), scope: twoTables },
];

/** The text of the one file whose name ends like this. */
function fileText(files: readonly ExportedFile[], ending: string): string {
  const found = files.filter(({ path }) => path.endsWith(`${ending}.php`));
  expect(found.map(({ path }) => path)).toHaveLength(1);
  return found[0]!.text;
}

function diagramWith(
  dialect: Diagram["dialect"],
  schema: Partial<Diagram["schema"]>,
  name = "Shop",
): Diagram {
  const diagram = blogDiagram();
  return {
    ...diagram,
    name,
    dialect,
    schema: {
      ...diagram.schema,
      schemas: [],
      enums: [],
      groups: [],
      notes: [],
      tables: [],
      relationships: [],
      ...schema,
    },
  };
}

describe("golden files", () => {
  for (const { name, document, scope } of goldenCases) {
    test(`EX-03.4 the migrations of ${name} are the shared golden files`, () => {
      checkExportFilesFixture(`laravel-${name}.json`, migrationsOf(document, scope));
    });
  }

  for (const dialect of laravelHardCaseDialects) {
    test(`EX-03.4 the diagram file of hard-cases-${dialect} is the hard cases`, () => {
      checkExportFilesFixture(
        `diagrams/laravel-hard-cases-${dialect}.dbts.json`,
        laravelHardCases(dialect),
      );
    });
  }

  const hasPhp = spawnSync("php", ["--version"]).status === 0;
  // Skipped where there is no `php`; CI's `sql` job runs the files themselves (EX-03.5).
  test.skipIf(!hasPhp)("EX-03.4 PHP reads every golden file without errors", () => {
    const folder = mkdtempSync(join(tmpdir(), "laravel-migrations-"));
    try {
      const paths = goldenCases.flatMap(({ name, document, scope }) =>
        migrationsOf(document, scope).map(({ text }, position) => {
          const path = join(folder, `${name}-${position}.php`);
          writeFileSync(path, text);
          return path;
        }),
      );
      const check = spawnSync("php", ["-l", ...paths], { encoding: "utf8" });
      expect(check.status, `${check.stdout}${check.stderr}`).toBe(0);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe("the files", () => {
  test("EX-03.1 one file per table, a second apart, each after the tables it references", () => {
    const document = onlineShop("mysql");
    const files = migrationsOf(document);
    expect(files.slice(0, 4).map(({ path }) => path)).toEqual([
      "database/migrations/2026_12_23_235958_create_users_table.php",
      "database/migrations/2026_12_23_235959_create_orders_table.php",
      "database/migrations/2026_12_24_000000_create_categories_table.php",
      "database/migrations/2026_12_24_000001_create_products_table.php",
    ]);
    const { tables, relationships } = document.schema;
    expect(files).toHaveLength(tables.length);
    const placeOf = (tableId: string) =>
      files.findIndex(({ path }) =>
        path.endsWith(`_create_${tables.find(({ id }) => id === tableId)!.name}_table.php`),
      );
    for (const { from, to } of relationships) {
      expect(placeOf(from.table_id)).toBeGreaterThan(placeOf(to.table_id));
    }
    const placeWithoutColumns = placeOf(tables.find(({ columns }) => columns.length === 0)!.id);
    for (const [place, { text }] of files.entries()) {
      expect(text).toContain("return new class extends Migration\n{");
      if (place !== placeWithoutColumns) {
        expect(text).toMatch(/public function up\(\): void\n[^}]*Schema::create\(/);
      }
      expect(text).toMatch(/public function down\(\): void\n[^}]*Schema::dropIfExists\(/);
    }
  });

  test("EX-03.1 the export request gives a zip of exactly the golden files", async () => {
    const client = new CoreClient(
      inProcessTransport(createTypescriptCore({ now: () => new Date(exportedAt) })),
    );
    await client.request("open", { bytes: encodeDocument(laravelHardCases("postgresql")) });
    const exported = await client.request("export", {
      format: "laravel",
      scope: "all",
      options: {},
    });
    client.close();
    expect([exported.filename, exported.mime]).toEqual([
      "Hard cases-laravel-migrations.zip",
      "application/zip",
    ]);
    const golden = migrationsOf(laravelHardCases("postgresql"));
    expect(new Uint8Array(exported.bytes)).toEqual(zipOf(golden, exportedAt));
  });

  test("EX-03.1 two tables with one file name get names of their own", () => {
    const files = migrationsOf(
      diagramWith("sqlite", { tables: [tableOf("a b", {}), tableOf("a-b", {}), tableOf("É", {})] }),
    );
    expect(
      files.map(({ path }) => path.slice("database/migrations/2026_12_23_235958_".length)),
    ).toEqual(["create_a_b_table.php", "create_a_b_table_2.php", "create___table.php"]);
  });

  test("EX-03.1 no tables give no files", () => {
    expect(migrationsOf(diagramWith("mysql", {}))).toEqual([]);
    expect(migrationsOf(diagramWith("sqlserver", {}))).toEqual([]);
  });
});

describe("what a database or PDO does not take", () => {
  test("EX-03.1 a table without columns is made only where the database takes one", () => {
    for (const [dialect, displayName] of [
      ["mysql", "MySQL"],
      ["mariadb", "MariaDB"],
      ["sqlite", "SQLite"],
      ["sqlserver", "SQL Server"],
    ] as const) {
      const [file] = migrationsOf(diagramWith(dialect, { tables: [tableOf("empty", {})] }));
      expect(file!.text).toContain(
        `// This table has no columns, which ${displayName} does not take, so nothing is created\n`,
      );
      expect(file!.text).not.toContain("Schema::create");
      expect(file!.text).toContain("Schema::dropIfExists('empty');");
    }
    const [file] = migrationsOf(diagramWith("postgresql", { tables: [tableOf("empty", {})] }));
    expect(file!.text).toContain("Schema::create('empty'");
  });

  test("EX-03.3 MySQL gets no SET NULL on a column that is never null, and a comment says so", () => {
    const withActions = (dialect: Diagram["dialect"]) =>
      fileText(
        migrationsOf(
          diagramWith(dialect, {
            tables: [
              tableOf("a", {
                columns: [columnOf("a.id", typeOf("int"), { primary_key: true })],
              }),
              tableOf("b", {
                columns: [
                  columnOf("b.a_id", typeOf("int"), { primary_key: true, nullable: true }),
                  columnOf("b.other_id", typeOf("int"), { nullable: true }),
                ],
              }),
            ],
            relationships: [
              relationshipOf("r-1", ["b.a_id"], ["a.id"], {
                on_delete: "cascade",
                on_update: "set_null",
              }),
              relationshipOf("r-2", ["b.other_id"], ["a.id"], { on_delete: "set_null" }),
            ],
          }),
        ),
        "create_b_table",
      );
    for (const [dialect, displayName] of [
      ["mysql", "MySQL"],
      ["mariadb", "MariaDB"],
    ] as const) {
      const text = withActions(dialect);
      expect(text).toContain(
        `// The foreign key (a_id) to a (id) has no ON UPDATE SET NULL, which ${displayName} refuses on a column that is never null\n`,
      );
      expect(text).toContain(
        "$table->foreign('a_id')->references('id')->on('a')->onDelete('cascade');",
      );
      expect(text).toContain("->on('a')->onDelete('set null');");
      expect(text.match(/refuses/g)).toHaveLength(1);
    }
    for (const dialect of ["postgresql", "sqlite"] as const) {
      expect(withActions(dialect)).toContain("->onDelete('cascade')->onUpdate('set null');");
      expect(withActions(dialect)).not.toContain("refuses");
    }
  });

  test("EX-03.2 an enum without values is a varchar where the database refuses it", () => {
    const withEnums = (dialect: Diagram["dialect"]) =>
      fileText(
        migrationsOf(
          diagramWith(dialect, {
            enums: [{ id: "e", schema_id: null, name: "kind", values: [], comment: "" }],
            tables: [
              tableOf("a", {
                columns: [
                  columnOf("a.named", { enum_id: "e", array_dims: 0 }),
                  columnOf("a.own", typeOf("enum", [], [])),
                  columnOf("a.many", typeOf("enum", [], ["b"])),
                ],
              }),
            ],
          }),
        ),
        "create_a_table",
      );
    const mysql = withEnums("mysql");
    expect(mysql).toContain("$table->string('named', 255);");
    expect(mysql).toContain("$table->string('own', 255);");
    expect(mysql).toContain("$table->enum('many', ['b']);");
    expect(mysql).toContain(
      "// The column named is an enum without values, which MySQL refuses, so it is a varchar(255)\n" +
        "// The column own is an enum without values, which MySQL refuses, so it is a varchar(255)\n",
    );
    for (const dialect of ["postgresql", "sqlite"] as const) {
      expect(withEnums(dialect)).not.toContain("refuses");
    }
  });

  test("EX-03.3 SQL with a ? outside its quotes runs unprepared", () => {
    const copies = fileText(migrationsOf(laravelHardCases("postgresql")), "create_copies_table");
    expect(copies).toContain(
      "DB::unprepared('ALTER TABLE copies ADD CONSTRAINT copies_not_lost CHECK (NOT labels ? \\'lost?\\')');",
    );
    expect(copies).toContain(
      "DB::unprepared('CREATE INDEX copies_rare ON copies ((labels ? \\'rare\\'))');",
    );
    expect(databaseStatement("COMMENT ON TABLE a IS 'why?';")).toBe(
      "DB::statement('COMMENT ON TABLE a IS \\'why?\\'');",
    );
  });

  test("EX-03.3 a table with a ? in a default is written as SQL", () => {
    const isRare = columnOf("copies.is_rare", typeOf("boolean"), {
      default: { kind: "expression", value: `'{"rare": 1}'::jsonb ? 'rare'` },
    });
    const title = columnOf("copies.title", typeOf("text"), {
      default: { kind: "string", value: "why?" },
    });
    const [rare] = migrationsOf(
      diagramWith("postgresql", { tables: [tableOf("copies", { columns: [isRare] })] }),
    );
    expect(rare!.text).toContain(
      '// PDO takes a "?" for a value to fill in, so this table is written as SQL\n',
    );
    expect(rare!.text).toContain("DB::unprepared('CREATE TABLE copies (");
    const [quoted] = migrationsOf(
      diagramWith("postgresql", { tables: [tableOf("copies", { columns: [title] })] }),
    );
    expect(quoted!.text).toContain("->default('why?')");
  });
});

describe("keys", () => {
  test("EX-03.3 each method turns foreign key checks off first and on last", () => {
    for (const { document, scope } of goldenCases) {
      for (const { text } of migrationsOf(document, scope)) {
        const bodies = text.split("(): void\n    {\n").slice(1);
        expect(bodies).toHaveLength(2);
        for (const body of bodies) {
          expect(body.startsWith("        Schema::disableForeignKeyConstraints();\n")).toBe(true);
          expect(body).toMatch(/\n {8}Schema::enableForeignKeyConstraints\(\);\n {4}\}\n/);
        }
      }
    }
  });

  test("EX-03.3 keys and indexes keep their names, column order and actions", () => {
    const files = migrationsOf(laravelHardCases("postgresql"));
    const shelves = fileText(files, "create_shelves_table");
    expect(shelves).toContain("$table->primary(['room', 'number']);");
    expect(shelves).toContain("RENAME CONSTRAINT shelves_pkey TO shelves_key");
    const copies = fileText(files, "create_copies_table");
    expect(copies).toContain(
      "$table->foreign(['room', 'shelf_number'], 'copies_shelf')->references(['room', 'number'])" +
        "->on('shelves')->onDelete('restrict')->onUpdate('cascade');",
    );
    expect(copies).toContain("$table->unique(['room', 'shelf_number'], 'copies_place');");
    const books = fileText(files, "create_books_table");
    expect(books).toContain(
      "->constrained('authors', 'id', 'books_written_by')->onDelete('cascade')->onUpdate('restrict');",
    );
    expect(books).toContain("$table->index('pages', 'books_pages', 'brin');");
    expect(books).toContain("$table->rawIndex('created_at DESC, title', 'books_newest');");
  });

  test("EX-03.3 the foreign keys of a cycle go into the last file, which drops them", () => {
    for (const dialect of ["mysql", "mariadb", "postgresql"] as const) {
      const files = migrationsOf(laravelHardCases(dialect));
      const last = files.at(-1)!;
      expect(last.path).toMatch(/_add_foreign_keys\.php$/);
      const [up = "", down = ""] = last.text.split("public function down()");
      expect(up).toContain("$table->foreign('favorite_book_id')->references('id')->on('books')");
      expect(down).toContain("$table->dropForeign('authors_favorite_book_id_foreign');");
    }
    // SQLite takes a foreign key to a table that comes later (D13).
    const files = migrationsOf(laravelHardCases("sqlite"));
    expect(files.some(({ path }) => path.includes("add_foreign_keys"))).toBe(false);
    expect(fileText(files, "create_authors_table")).toContain("->constrained('books')");
  });

  test("EX-03.3 a foreign key to its own table waits for a key Laravel adds later", () => {
    const text = fileText(migrationsOf(laravelHardCases("postgresql")), "create_categories_table");
    const createdAt = text.indexOf("Schema::create('library.categories'");
    const referencedAt = text.indexOf("Schema::table('library.categories'");
    expect(createdAt).toBeGreaterThan(0);
    expect(referencedAt).toBeGreaterThan(createdAt);
    const authors = fileText(migrationsOf(laravelHardCases("postgresql")), "create_authors_table");
    expect(authors).toContain("->constrained('authors')->onDelete('set null');");
  });

  test("EX-03.3 checks and enum types are statements, and SQLite's checks stand in the columns", () => {
    const files = migrationsOf(laravelHardCases("postgresql"));
    expect(files[0]!.path).toMatch(/_create_schemas_and_types\.php$/);
    expect(files[0]!.text).toContain("DB::statement('CREATE SCHEMA IF NOT EXISTS library');");
    expect(files[0]!.text).toContain(
      `DB::statement('CREATE TYPE library."Copy Status" AS ENUM (\\'in\\', \\'it\\'\\'s out\\')');`,
    );
    expect(files[0]!.text).toContain(
      `DB::statement('DROP TYPE IF EXISTS library."Copy Status" CASCADE');`,
    );
    expect(fileText(files, "create_books_table")).toContain(
      "DB::statement('ALTER TABLE books ADD CONSTRAINT books_price_positive CHECK (price >= 0)');",
    );
    const sqlite = fileText(migrationsOf(laravelHardCases("sqlite")), "create_books_table");
    expect(sqlite).not.toContain("ADD CONSTRAINT");
    expect(sqlite).toContain("CHECK (price >= 0)");
    expect(sqlite).toContain('CONSTRAINT "books_worth_it" CHECK (price < 1000 OR pages > 10)');
    // `timestamps()` cannot hold the table's checks, which stand on the last column.
    expect(sqlite).not.toContain("$table->timestamps()");
  });

  test("EX-03.3 two foreign keys of one column and a taken unique name get names of their own", () => {
    const text = fileText(
      migrationsOf(
        diagramWith("postgresql", {
          tables: [
            tableOf("a", { columns: [columnOf("a.id", typeOf("bigint"), { primary_key: true })] }),
            tableOf("b", {
              columns: [
                columnOf("b.a_id", typeOf("bigint"), { unique: true }),
                columnOf("b.code", typeOf("text"), { unique: true }),
              ],
              indexes: [
                indexOf("i", { kind: "unique", parts: [{ column_id: "b.a_id", order: "asc" }] }),
              ],
            }),
          ],
          relationships: [
            relationshipOf("r-1", ["b.a_id"], ["a.id"]),
            relationshipOf("r-2", ["b.a_id"], ["a.id"]),
          ],
        }),
      ),
      "create_b_table",
    );
    expect(text).toContain(
      "$table->foreignId('a_id')->unique('b_a_id_unique_2')->constrained('a');",
    );
    expect(text).toContain(
      "$table->foreign('a_id', 'b_a_id_foreign_2')->references('id')->on('a');",
    );
    expect(text).toContain("$table->text('code')->unique();");
  });

  test("EX-03.3 names Laravel would split are written as SQL", () => {
    const files = migrationsOf(laravelHardCases("mysql"));
    const daily = fileText(files, "create_stats_daily_table");
    expect(daily).toContain("DB::statement('CREATE TABLE `stats.daily` (");
    expect(daily).toContain("DB::statement('DROP TABLE IF EXISTS `stats.daily`');");
    expect(daily).not.toContain("Schema::create");
    const notes = fileText(files, "create_daily_notes_table");
    expect(notes).toContain("Schema::create('daily_notes'");
    expect(notes).toContain("ADD KEY `notes.by_day` (`day_id`)");
    expect(notes).toContain("REFERENCES `stats.daily` (`id`)");
    expect(fileText(files, "add_foreign_keys")).toContain(
      "DB::statement('ALTER TABLE `stats.daily` DROP CONSTRAINT `stats_daily_note_id_foreign`');",
    );
    // The counting column's key would come too late.
    expect(fileText(files, "create_tickets_table")).toContain("AUTO_INCREMENT UNIQUE");
  });
});

describe("SQL Server", () => {
  const files = migrationsOf(laravelHardCases("sqlserver"));

  test("EX-03.3 schemas are made only where they are missing, with their comments", () => {
    expect(files[0]!.path).toMatch(/_create_schemas_and_types\.php$/);
    expect(files[0]!.text).toContain(
      "DB::statement('IF SCHEMA_ID(N\\'library\\') IS NULL EXEC(N\\'CREATE SCHEMA [library]\\')');",
    );
    expect(files[0]!.text).toContain("@value = N\\'It\\'\\'s for books\\'");
    expect(files[0]!.text).not.toContain("GO");
  });

  test("EX-03.3 keys keep their names and order, and a counter its steps", () => {
    const stops = fileText(files, "create_stops_table");
    expect(stops).toContain("$table->id()->primary('stops_key');");
    expect(stops).toContain("CREATE SPATIAL INDEX [stops_place]");
    expect(fileText(files, "create_shelves_table")).toContain(
      "$table->primary(['room', 'number'], 'shelves_key');",
    );
    const receipts = fileText(files, "create_receipts_table");
    expect(receipts).toContain("$table->rawColumn('number', 'bigint IDENTITY(1000,10)');");
    const keyAt = receipts.indexOf("ADD CONSTRAINT [receipts_newest] PRIMARY KEY ([number] DESC)");
    expect(keyAt).toBeGreaterThan(0);
    expect(receipts.indexOf("$table->foreign('corrects_number')")).toBeGreaterThan(keyAt);
    expect(fileText(files, "create_tickets_table")).toContain(
      "$table->integer('number')->autoIncrement()->unique();",
    );
    expect(fileText(files, "create_visits_table")).toContain("'int IDENTITY(1,1)'");
  });

  test("EX-03.3 a unique key over a column that may be null leaves the nulls out", () => {
    const books = fileText(files, "create_books_table");
    expect(books).toContain(
      "CREATE UNIQUE INDEX [books_translator_id_unique] ON [books] ([translator_id]) WHERE [translator_id] IS NOT NULL",
    );
    expect(books).toContain("$table->string('title', 120)->unique('books_title_unique_2');");
    expect(fileText(files, "create_copies_table")).toContain(
      "WHERE [room] IS NOT NULL AND [shelf_number] IS NOT NULL",
    );
  });

  test("EX-03.3 comments are statements, and RESTRICT is NO ACTION", () => {
    const books = fileText(files, "create_books_table");
    expect(books).not.toContain("->comment(");
    expect(books).toContain("@level2type = N\\'INDEX\\', @level2name = N\\'books_newest\\'");
    expect(books).toContain("->onDelete('cascade')->onUpdate('no action');");
    expect(files.some(({ text }) => text.includes("restrict"))).toBe(false);
  });

  test("EX-03.1 a table with a quote in its name is dropped by SQL, since Laravel does not escape it", () => {
    expect(fileText(files, "create_reader_s___list_table")).toContain(
      "DB::statement('DROP TABLE IF EXISTS [Reader\\'s $ list]');",
    );
  });

  test("EX-03.3 a second counting column does not count, and a comment says so", () => {
    const [file] = migrationsOf(
      diagramWith("sqlserver", {
        tables: [
          tableOf("a", {
            columns: [
              columnOf("a.id", typeOf("int"), { primary_key: true, auto_increment: true }),
              columnOf("a.other", typeOf("int"), { auto_increment: true }),
            ],
          }),
        ],
      }),
    );
    expect(file!.text).toContain(
      "// The column other does not count, since SQL Server counts in only one column of a table\n",
    );
    expect(file!.text).toContain("$table->integer('other');");
  });
});

describe("scope", () => {
  test("EX-03.6 a scope exports only its tables and names the foreign keys it leaves out", () => {
    const files = migrationsOf(onlineShop("mysql"), twoTables);
    expect(files.map(({ path }) => path.replace(/^.*_\d{6}_/, ""))).toEqual([
      "create_orders_table.php",
      "create_order_items_table.php",
    ]);
    const leftOut =
      "// The foreign key (product_id) to products (id) is left out, since products is not in this export\n";
    const text = files[1]!.text;
    expect(text.indexOf(leftOut)).toBeGreaterThan(0);
    expect(text.indexOf(leftOut)).toBeLessThan(text.indexOf("use Illuminate"));
    expect(text).toContain("->on('orders')");
    expect(text).not.toContain("->on('products')");
    expect(fileText(migrationsOf(onlineShop("mysql")), "create_order_items_table")).not.toContain(
      "is left out",
    );
  });
});
