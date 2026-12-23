// Export in the TypeScript core, through messages only (09-core-interface.md, Export): SQL per
// dialect, our JSON and DBML, the scope, and SQL round trips through the importer.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  blogDiagramFromNewerVersion,
  blogDiagramWithGroupAndNote,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient, CoreRequestError } from "../../core-client";
import mysqlDump from "../import/sql/fixtures/shop-mysql.sql?raw";
import postgresqlDump from "../import/sql/fixtures/shop-postgresql.sql?raw";
import { createTypescriptCore } from "../index";

function startCore(): CoreClient {
  return new CoreClient(inProcessTransport(createTypescriptCore()));
}

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

async function exportText(
  client: CoreClient,
  format: "sql" | "json" | "dbml",
  scope: "all" | { ids: string[] } = "all",
  options: Record<string, unknown> = {},
) {
  const exported = await client.request("export", { format, scope, options });
  return { ...exported, text: new TextDecoder().decode(exported.bytes) };
}

/** The schema with every id replaced by the name of what it points to, to compare two imports. */
function schemaByNames(document: Diagram): unknown {
  const names = new Map<string, string>();
  for (const namespace of document.schema.schemas) {
    names.set(namespace.id, `schema:${namespace.name}`);
  }
  for (const namedEnum of document.schema.enums) {
    names.set(namedEnum.id, `enum:${namedEnum.name}`);
  }
  for (const table of document.schema.tables) {
    names.set(table.id, `table:${table.name}`);
    for (const column of table.columns) {
      names.set(column.id, `column:${table.name}.${column.name}`);
    }
  }
  return JSON.parse(
    JSON.stringify(document.schema, (key, value: unknown) => {
      if (key === "id") {
        return undefined;
      }
      return typeof value === "string" && names.has(value) ? names.get(value) : value;
    }),
  );
}

/** Opens the SQL, exports it as SQL, opens that again and compares the two schemas (EX-02.3). */
async function expectSameSchemaAfterRoundTrip(sql: string): Promise<void> {
  const client = startCore();
  await client.request("open", { bytes: bytesOf(sql), name: "Shop" });
  const first = await documentOf(client);
  const { text } = await exportText(client, "sql");
  await client.request("open", { bytes: bytesOf(text), name: "Shop" });
  const second = await documentOf(client);
  expect(second.dialect).toBe(first.dialect);
  expect(schemaByNames(second)).toEqual(schemaByNames(first));
  client.close();
}

describe("SQL export", () => {
  test("EX-02.1 MySQL: one CREATE TABLE per table with columns, keys, checks, indexes and comments, foreign keys at the end", async () => {
    const client = startCore();
    await client.request("open", { bytes: bytesOf(mysqlDump), name: "Shop" });
    const { filename, mime, text } = await exportText(client, "sql");
    expect([filename, mime]).toEqual(["Shop.sql", "application/sql"]);
    expect(text).toContain(
      [
        "CREATE TABLE `customers` (",
        "  `id` int UNSIGNED NOT NULL AUTO_INCREMENT,",
        "  `email` varchar(255) NOT NULL UNIQUE COMMENT 'Sign-in address',",
        "  `name` varchar(100) DEFAULT NULL,",
        "  `status` enum('active', 'suspended', 'closed') NOT NULL DEFAULT 'active',",
        "  `interests` set('books', 'music', 'games') DEFAULT NULL,",
        "  `balance` decimal(10, 2) NOT NULL DEFAULT 0,",
        "  `is_verified` tinyint(1) NOT NULL DEFAULT 0,",
        "  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,",
        "  `note` text,",
        "  PRIMARY KEY (`id`),",
        "  KEY `customers_name_index` (`name`) USING BTREE",
        ") COMMENT='People who buy';",
      ].join("\n"),
    );
    expect(text).toContain("  CONSTRAINT `orders_total_check` CHECK (`total` >= 0),");
    expect(text).toContain("  PRIMARY KEY (`order_id`, `line_number`),");
    const foreignKeysAt = text.indexOf(
      "ALTER TABLE `orders` ADD CONSTRAINT `orders_customer_id_foreign`",
    );
    expect(foreignKeysAt).toBeGreaterThan(text.lastIndexOf("CREATE TABLE"));
    expect(text).toContain(
      "ALTER TABLE `orders` ADD CONSTRAINT `orders_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;",
    );
    client.close();
  });

  test("EX-02.1 PostgreSQL: schemas and enum types first, indexes and comments after each table, foreign keys at the end", async () => {
    const client = startCore();
    await client.request("open", { bytes: bytesOf(postgresqlDump), name: "Shop" });
    const { text } = await exportText(client, "sql");
    expect(text).toContain("CREATE SCHEMA IF NOT EXISTS billing;");
    expect(text).toContain("CREATE TYPE order_status AS ENUM ('pending', 'paid', 'shipped');");
    expect(text).toContain(
      [
        "CREATE TABLE customers (",
        "  id integer NOT NULL GENERATED BY DEFAULT AS IDENTITY,",
        "  email varchar(255) NOT NULL UNIQUE,",
        "  display_name text,",
        "  tags text[] DEFAULT '{}',",
        "  created_at timestamptz NOT NULL DEFAULT now(),",
        "  updated_at timestamp,",
        "  PRIMARY KEY (id)",
        ");",
        "CREATE INDEX customers_lower_email_idx ON customers USING btree ((lower((email)::text)));",
        "CREATE INDEX customers_tags_idx ON customers USING gin (tags);",
        "COMMENT ON TABLE customers IS 'People who buy';",
        "COMMENT ON COLUMN customers.email IS 'Sign-in address';",
      ].join("\n"),
    );
    expect(text).toContain('CREATE TABLE billing."invoice lines" (');
    expect(text).toContain("  status order_status NOT NULL DEFAULT 'pending',");
    expect(text).toContain("  CONSTRAINT orders_total_check CHECK (total >= (0)::numeric)");
    expect(
      text
        .trimEnd()
        .endsWith(
          'ALTER TABLE billing."invoice lines" ADD CONSTRAINT invoice_lines_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE;',
        ),
    ).toBe(true);
    client.close();
  });

  test("EX-02.3 exporting and importing again gives the same schema (MySQL fixture)", async () => {
    await expectSameSchemaAfterRoundTrip(mysqlDump);
  });

  test("EX-02.3 exporting and importing again gives the same schema (PostgreSQL fixture)", async () => {
    await expectSameSchemaAfterRoundTrip(postgresqlDump);
  });

  test("EX-02.2 MySQL: NUL and Ctrl-Z in a string are written as escapes and read back the same", async () => {
    const tokensDump = [
      "CREATE TABLE `tokens` (",
      "  `token` binary(4) NOT NULL DEFAULT '\\0\\0\\0\\0',",
      "  `marker` varchar(10) DEFAULT 'a\\Zb'",
      ") ENGINE=InnoDB;",
    ].join("\n");
    const client = startCore();
    await client.request("open", { bytes: bytesOf(tokensDump), name: "Tokens" });
    const { text } = await exportText(client, "sql");
    expect(text).toContain("  `token` binary(4) NOT NULL DEFAULT '\\0\\0\\0\\0',");
    expect(text).toContain("  `marker` varchar(10) DEFAULT 'a\\Zb'");
    expect(text).not.toContain("\0");
    client.close();
    await expectSameSchemaAfterRoundTrip(tokensDump);
  });

  test("EX-02.1 MySQL writes an index part's prefix length and PostgreSQL leaves it out", async () => {
    const pagesDump = [
      "CREATE TABLE `pages` (",
      "  `id` int NOT NULL,",
      "  `title` varchar(255) NOT NULL,",
      "  PRIMARY KEY (`id`),",
      "  KEY `pages_title` (`title`(42),`id` DESC)",
      ") ENGINE=InnoDB;",
    ].join("\n");
    const client = startCore();
    await client.request("open", { bytes: bytesOf(pagesDump), name: "Pages" });
    const mysql = await exportText(client, "sql");
    expect(mysql.text).toContain("KEY `pages_title` (`title`(42), `id` DESC)");
    const document = await documentOf(client);
    await client.request("open", {
      bytes: encodeDocument({ ...document, dialect: "postgresql" }),
      name: "Pages",
    });
    const postgresql = await exportText(client, "sql");
    expect(postgresql.text).toContain("CREATE INDEX pages_title ON pages (title, id DESC);");
    expect(postgresql.text).not.toContain("(42)");
    client.close();
    await expectSameSchemaAfterRoundTrip(pagesDump);
  });

  test("sample rows are written as INSERT statements when asked", async () => {
    const client = startCore();
    await client.request("new", { name: "Shop", dialect: "postgresql" });
    await client.request("apply", {
      label: "Add",
      merge_key: null,
      ops: [
        {
          op: "table.add",
          table: {
            id: "t-1",
            name: "colors",
            columns: [
              { id: "c-1", name: "id", type: { name: "integer", params: [], array_dims: 0 } },
              { id: "c-2", name: "name", type: { name: "text", params: [], array_dims: 0 } },
            ],
            records: {
              columns: ["c-1", "c-2"],
              rows: [
                [1, "red"],
                [2, "it's blue"],
              ],
            },
          },
          position: { x: 0, y: 0 },
        },
      ],
    });
    const { text } = await exportText(client, "sql", "all", { include_records: true });
    expect(text).toContain(
      "INSERT INTO colors (id, name) VALUES\n  (1, 'red'),\n  (2, 'it''s blue');",
    );
    expect((await exportText(client, "sql")).text).not.toContain("INSERT");
    const wrong = await client
      .request("export", { format: "sql", scope: "all", options: { include_records: "yes" } })
      .catch((error: CoreRequestError) => error.code);
    expect(wrong).toBe("invalid_request");
    client.close();
  });

  test("EX-01.1 SQL export writes DROP statements first when asked", async () => {
    const client = startCore();
    await client.request("open", { bytes: bytesOf(postgresqlDump), name: "Shop" });
    const { text: postgresqlText } = await exportText(client, "sql", "all", {
      include_drop_statements: true,
    });
    const postgresqlDrops = [
      'DROP TABLE IF EXISTS billing."invoice lines", orders, customers CASCADE;',
      "DROP TYPE IF EXISTS order_status CASCADE;",
    ].join("\n");
    expect(postgresqlText).toContain(postgresqlDrops);
    expect(postgresqlText.indexOf(postgresqlDrops)).toBeLessThan(
      postgresqlText.indexOf("CREATE SCHEMA"),
    );
    expect((await exportText(client, "sql")).text).not.toContain("DROP");

    await client.request("open", { bytes: bytesOf(mysqlDump), name: "Shop" });
    const { text: mysqlText } = await exportText(client, "sql", "all", {
      include_drop_statements: true,
    });
    const mysqlDrops = [
      "SET FOREIGN_KEY_CHECKS = 0;",
      "DROP TABLE IF EXISTS `order items`, `orders`, `customers`;",
      "SET FOREIGN_KEY_CHECKS = 1;",
    ].join("\n");
    expect(mysqlText).toContain(mysqlDrops);
    expect(mysqlText.indexOf(mysqlDrops)).toBeLessThan(mysqlText.indexOf("CREATE TABLE"));
    expect(mysqlText).not.toContain("DROP TYPE");
    client.close();
  });

  test("EX-01.1 SQL export leaves comments out when asked", async () => {
    const client = startCore();
    for (const dump of [mysqlDump, postgresqlDump]) {
      await client.request("open", { bytes: bytesOf(dump), name: "Shop" });
      const withComments = (await exportText(client, "sql", "all", { include_comments: true }))
        .text;
      expect(withComments).toContain("People who buy");
      expect(withComments).toContain("Sign-in address");
      expect(withComments).toBe((await exportText(client, "sql")).text);
      const { text } = await exportText(client, "sql", "all", { include_comments: false });
      expect(text).not.toContain("People who buy");
      expect(text).not.toContain("Sign-in address");
      expect(text).not.toMatch(/COMMENT/);
      expect(text).toContain("CREATE TABLE");
    }
    client.close();
  });

  test("EX-01.1 PostgreSQL SQL export wraps the script in a transaction when asked", async () => {
    const client = startCore();
    await client.request("open", { bytes: bytesOf(postgresqlDump), name: "Shop" });
    const { text } = await exportText(client, "sql", "all", {
      include_drop_statements: true,
      wrap_in_transaction: true,
    });
    const blocks = text.trimEnd().split("\n\n");
    expect(blocks[1]).toBe("BEGIN;");
    expect(blocks[2]).toMatch(/^DROP TABLE IF EXISTS /);
    expect(blocks.at(-1)).toBe("COMMIT;");
    expect((await exportText(client, "sql")).text).not.toMatch(/BEGIN;|COMMIT;/);
    client.close();
  });

  test("EX-01.1 MySQL SQL export refuses a transaction", async () => {
    const client = startCore();
    await client.request("open", { bytes: bytesOf(mysqlDump), name: "Shop" });
    const refusal = await client
      .request("export", { format: "sql", scope: "all", options: { wrap_in_transaction: true } })
      .catch((error: CoreRequestError) => error);
    expect(refusal).toBeInstanceOf(CoreRequestError);
    expect((refusal as CoreRequestError).code).toBe("invalid_request");
    expect((refusal as CoreRequestError).message).toContain(
      "MySQL cannot run DDL inside a transaction",
    );
    client.close();
  });

  test("EX-02.2 MySQL and MariaDB get no empty enum, no table without columns and no SET NULL on a column that is never null", async () => {
    const client = startCore();
    for (const [dialect, dialectName] of [
      ["mysql", "MySQL"],
      ["mariadb", "MariaDB"],
    ] as const) {
      const shopFile = new URL(
        `../../../../../../../packages/core-protocol/fixtures/online-shop/${dialect}.dbts.json`,
        import.meta.url,
      );
      await client.request("open", { bytes: bytesOf(readFileSync(shopFile, "utf8")) });
      const { text } = await exportText(client, "sql", "all", { include_comments: false });
      expect(text).not.toContain("enum()");
      expect(text).toContain(
        `-- The table archived_orders has no columns, which ${dialectName} refuses, so it is not created\n`,
      );
      expect(text).not.toContain("CREATE TABLE `archived_orders`");
      expect(text).toContain("  `kind` varchar(255) NOT NULL,");
      expect(text).toContain(
        `-- The column kind is an enum without values, which ${dialectName} refuses, so it is a varchar(255)\nCREATE TABLE \`coupons\``,
      );
      expect(text).toContain(
        `-- The foreign key (category_id) to categories (id) has no ON DELETE SET NULL, which ${dialectName} refuses on a column that is never null\nCREATE TABLE \`products\``,
      );
      expect(text).toMatch(
        /ALTER TABLE `products` ADD FOREIGN KEY .* REFERENCES `categories` \(`id`\);/,
      );
    }
    // PostgreSQL and SQLite take the enum and the SET NULL.
    for (const dialect of ["postgresql", "sqlite"]) {
      const shopFile = new URL(
        `../../../../../../../packages/core-protocol/fixtures/online-shop/${dialect}.dbts.json`,
        import.meta.url,
      );
      await client.request("open", { bytes: bytesOf(readFileSync(shopFile, "utf8")) });
      const { text } = await exportText(client, "sql");
      expect(text).toContain("ON DELETE SET NULL");
      expect(text).not.toMatch(/^-- The (column|foreign key)/m);
    }
    client.close();
  });

  test("EX-02.2 SQLite gets a line in place of a table without columns, which PostgreSQL still gets", async () => {
    const client = startCore();
    const exportedShop = async (dialect: string) => {
      const shopFile = new URL(
        `../../../../../../../packages/core-protocol/fixtures/online-shop/${dialect}.dbts.json`,
        import.meta.url,
      );
      await client.request("open", { bytes: bytesOf(readFileSync(shopFile, "utf8")) });
      return (await exportText(client, "sql")).text;
    };
    const sqliteText = await exportedShop("sqlite");
    expect(sqliteText).toContain(
      "\n\n-- The table archived_orders has no columns, which SQLite refuses, so it is not created\n",
    );
    expect(sqliteText).not.toContain('CREATE TABLE "archived_orders"');
    const postgresqlText = await exportedShop("postgresql");
    expect(postgresqlText).toContain("CREATE TABLE archived_orders (");
    expect(postgresqlText).not.toContain("-- The table");
    client.close();
  });

  test("SQL export options must be true or false", async () => {
    const client = startCore();
    await client.request("open", { bytes: bytesOf(postgresqlDump), name: "Shop" });
    for (const name of ["include_drop_statements", "include_comments", "wrap_in_transaction"]) {
      const wrong = await client
        .request("export", { format: "sql", scope: "all", options: { [name]: "yes" } })
        .catch((error: CoreRequestError) => error);
      expect((wrong as CoreRequestError).code).toBe("invalid_request");
      expect((wrong as CoreRequestError).message).toContain(`${name} must be true or false`);
    }
    client.close();
  });
});

describe("JSON and DBML export, scope and refusals", () => {
  test("EX-06.1 JSON export writes the full .dbts.json document; opening it gives an identical diagram", async () => {
    const client = startCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    const saved = await documentOf(client);
    const { filename, mime, text } = await exportText(client, "json");
    expect([filename, mime]).toEqual(["Blog.dbts.json", "application/json"]);
    await client.request("open", { bytes: bytesOf(text) });
    expect(await documentOf(client)).toEqual(saved);
    client.close();
  });

  test("GR-06.1 groups never appear in SQL export, for either dialect", async () => {
    const client = startCore();
    for (const dialect of ["mysql", "postgresql"] as const) {
      await client.request("open", {
        bytes: encodeDocument({ ...blogDiagramWithGroupAndNote(), dialect }),
      });
      const { text } = await exportText(client, "sql");
      expect(text).toMatch(/CREATE TABLE \W?posts/);
      expect(text).not.toContain("Content");
      expect(text).not.toContain("g-content");
    }
    client.close();
  });

  test("SN-05.1 notes never appear in SQL export, in any dialect that writes SQL", async () => {
    const client = startCore();
    for (const dialect of ["mysql", "mariadb", "postgresql"] as const) {
      await client.request("open", {
        bytes: encodeDocument({ ...blogDiagramWithGroupAndNote(), dialect }),
      });
      const { text } = await exportText(client, "sql");
      expect(text).toMatch(/CREATE TABLE \W?users/);
      expect(text).not.toContain("Remember to add tags");
    }
    client.close();
  });

  test("EX-01.2 an export of some tables leaves out relationships to tables outside the scope", async () => {
    const client = startCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    const both = await exportText(client, "sql", { ids: ["t-users", "t-posts"] });
    expect(both.text).toContain("FOREIGN KEY");
    const one = await exportText(client, "sql", { ids: ["t-posts"] });
    expect(one.text).toContain("CREATE TABLE posts");
    expect(one.text).not.toContain("CREATE TABLE users");
    expect(one.text).not.toContain("FOREIGN KEY");
    const json = JSON.parse(
      (await exportText(client, "json", { ids: ["t-posts"] })).text,
    ) as Diagram;
    expect(json.schema.tables.map((table) => table.name)).toEqual(["posts"]);
    expect(json.schema.relationships).toEqual([]);
    const dbml = await exportText(client, "dbml", { ids: ["t-users"] });
    expect([dbml.filename, dbml.mime]).toEqual(["Blog.dbml", "text/plain"]);
    expect(dbml.text).toContain("Table users {");
    expect(dbml.text).not.toContain("Ref");
    const missing = await client
      .request("export", { format: "sql", scope: { ids: ["t-missing"] }, options: {} })
      .catch((error: CoreRequestError) => error.code);
    expect(missing).toBe("not_found");
    client.close();
  });

  test("a read-only diagram exports; formats this core cannot write are refused with unsupported", async () => {
    const client = startCore();
    await client.request("open", { bytes: encodeDocument(blogDiagramFromNewerVersion()) });
    expect((await exportText(client, "sql")).text).toContain("CREATE TABLE users");
    const adonis = await client
      .request("export", { format: "adonis", scope: "all", options: {} })
      .catch((error: CoreRequestError) => error.code);
    expect(adonis).toBe("unsupported");
    client.close();
  });
});
