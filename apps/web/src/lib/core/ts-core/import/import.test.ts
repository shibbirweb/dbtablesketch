// Import in the TypeScript core, through messages only (09-core-interface.md, Import): format and
// dialect detection, the SQL DDL importer on MySQL and PostgreSQL dumps, the import log, name
// clashes, undo, placement, the size limit, progress and cancel, and `open` of SQL.
import type { Column, Diagram, Table } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  blogDiagramFromNewerVersion,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient, CoreRequestError } from "../../core-client";
import { createTypescriptCore } from "../index";
import mysqlDump from "./sql/fixtures/shop-mysql.sql?raw";
import postgresqlDump from "./sql/fixtures/shop-postgresql.sql?raw";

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

/** Imports SQL into a new empty diagram and returns the parse result and the diagram after. */
async function importSql(text: string, dialect: "mysql" | "postgresql" | "sqlite" = "mysql") {
  const client = startCore();
  await client.request("new", { name: "Shop", dialect });
  const parsed = await client.request("import.parse", { bytes: bytesOf(text) });
  await client.request("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
  const document = await documentOf(client);
  client.close();
  return { parsed, document };
}

function table(document: Diagram, name: string): Table {
  const found = document.schema.tables.find((candidate) => candidate.name === name);
  expect(found, `table ${name}`).toBeDefined();
  return found!;
}

function column(owner: Table, name: string): Column {
  const found = owner.columns.find((candidate) => candidate.name === name);
  expect(found, `column ${owner.name}.${name}`).toBeDefined();
  return found!;
}

function columnName(document: Diagram, columnId: string): string {
  for (const candidate of document.schema.tables) {
    const found = candidate.columns.find((owned) => owned.id === columnId);
    if (found) {
      return `${candidate.name}.${found.name}`;
    }
  }
  return columnId;
}

describe("import format and dialect", () => {
  test("IM-02.1 the format and the SQL dialect are detected, and both can be overridden", async () => {
    const client = startCore();
    await client.request("new", { name: "Shop", dialect: "sqlite" });
    const mysql = await client.request("import.parse", { bytes: bytesOf(mysqlDump) });
    expect([mysql.format, mysql.dialect]).toEqual(["sql", "mysql"]);
    const postgresql = await client.request("import.parse", { bytes: bytesOf(postgresqlDump) });
    expect([postgresql.format, postgresql.dialect]).toEqual(["sql", "postgresql"]);
    const ours = await client.request("import.parse", { bytes: encodeDocument(blogDiagram()) });
    expect([ours.format, ours.dialect]).toEqual(["dbtablesketch", "postgresql"]);
    const chosen = await client.request("import.parse", {
      bytes: bytesOf("CREATE TABLE plain (id int);"),
      format: "sql",
      dialect: "postgresql",
    });
    expect(chosen.dialect).toBe("postgresql");
    const sqlserver = await client.request("import.parse", {
      bytes: bytesOf("CREATE TABLE plain (id int);"),
      dialect: "sqlserver",
    });
    expect(sqlserver.dialect).toBe("sqlserver");
    const unknown = await client
      .request("import.parse", { bytes: bytesOf("just some words") })
      .catch((error: CoreRequestError) => error.code);
    expect(unknown).toBe("parse_error");
    client.close();
  });
});

describe("SQL DDL import", () => {
  test("IM-05.1 CREATE TABLE brings columns, types and params, nullability, defaults with their kind, keys and indexes (MySQL)", async () => {
    const { document } = await importSql(mysqlDump);
    const customers = table(document, "customers");
    expect(customers.columns.map((owned) => owned.name)).toEqual([
      "id",
      "email",
      "name",
      "status",
      "interests",
      "balance",
      "is_verified",
      "created_at",
      "note",
    ]);
    expect(column(customers, "id")).toMatchObject({
      type: { name: "int", params: [], array_dims: 0 },
      unsigned: true,
      auto_increment: true,
      primary_key: true,
      nullable: false,
    });
    expect(column(customers, "email")).toMatchObject({
      type: { name: "varchar", params: [255] },
      nullable: false,
      unique: true,
    });
    expect(column(customers, "name").nullable).toBe(true);
    expect(column(customers, "name").default).toEqual({ kind: "null" });
    expect(column(customers, "balance")).toMatchObject({
      type: { name: "decimal", params: [10, 2] },
      default: { kind: "number", value: 0 },
    });
    expect(column(customers, "status").default).toEqual({ kind: "string", value: "active" });
    expect(column(customers, "created_at").default).toEqual({
      kind: "expression",
      value: "CURRENT_TIMESTAMP",
    });
    expect(customers.indexes).toEqual([
      expect.objectContaining({
        name: "customers_name_index",
        kind: "index",
        method: "btree",
        parts: [{ column_id: column(customers, "name").id, order: "asc" }],
      }),
    ]);
  });

  test("IM-05.1 CREATE TABLE and ALTER TABLE bring keys, identity and serial columns and indexes (PostgreSQL)", async () => {
    const { document } = await importSql(postgresqlDump, "postgresql");
    const customers = table(document, "customers");
    expect(column(customers, "id")).toMatchObject({
      type: { name: "integer" },
      primary_key: true,
      auto_increment: true,
      default: null,
    });
    expect(column(customers, "email")).toMatchObject({
      type: { name: "varchar", params: [255] },
      unique: true,
    });
    expect(column(customers, "created_at")).toMatchObject({
      type: { name: "timestamptz" },
      nullable: false,
      default: { kind: "expression", value: "now()" },
    });
    expect(column(customers, "updated_at").type).toMatchObject({ name: "timestamp" });
    const orders = table(document, "orders");
    expect(column(orders, "id")).toMatchObject({ auto_increment: true, primary_key: true });
    expect(customers.indexes.map((index) => [index.name, index.method, index.parts])).toEqual([
      [
        "customers_lower_email_idx",
        "btree",
        [{ expression: "lower((email)::text)", order: "asc" }],
      ],
      ["customers_tags_idx", "gin", [{ column_id: column(customers, "tags").id, order: "asc" }]],
    ]);
    const lines = table(document, "invoice lines");
    expect(lines.indexes).toEqual([
      expect.objectContaining({ kind: "primary", parts: expect.arrayContaining([]) }),
    ]);
    expect(lines.indexes[0]!.parts).toHaveLength(2);
    expect(column(lines, "amount").default).toEqual({ kind: "number", value: 0 });
  });

  test("IM-05.2 foreign keys (inline, table constraints and ALTER TABLE) become relationships with on delete and on update", async () => {
    const inline = await importSql(
      [
        "CREATE TABLE authors (id int PRIMARY KEY);",
        "CREATE TABLE books (id int PRIMARY KEY, author_id int REFERENCES authors ON DELETE CASCADE);",
      ].join("\n"),
    );
    expect(inline.document.schema.relationships).toEqual([
      expect.objectContaining({ kind: "many_to_one", on_delete: "cascade", on_update: null }),
    ]);
    const { document } = await importSql(mysqlDump);
    const relationships = document.schema.relationships.map((relationship) => ({
      name: relationship.name,
      from: relationship.from.column_ids.map((columnId) => columnName(document, columnId)),
      to: relationship.to.column_ids.map((columnId) => columnName(document, columnId)),
      onDelete: relationship.on_delete,
      onUpdate: relationship.on_update,
      fromOptional: relationship.from_optional,
    }));
    expect(relationships).toEqual([
      {
        name: "orders_customer_id_foreign",
        from: ["orders.customer_id"],
        to: ["customers.id"],
        onDelete: "set_null",
        onUpdate: "cascade",
        fromOptional: true,
      },
      {
        name: "order_items_order_id_foreign",
        from: ["order items.order_id"],
        to: ["orders.id"],
        onDelete: "cascade",
        onUpdate: null,
        fromOptional: false,
      },
    ]);
    const postgresql = await importSql(postgresqlDump, "postgresql");
    expect(
      postgresql.document.schema.relationships.map((relationship) => [
        relationship.name,
        relationship.on_delete,
      ]),
    ).toEqual([
      ["orders_customer_id_fkey", "set_null"],
      ["invoice_lines_order_id_fkey", "cascade"],
    ]);
  });

  test("IM-05.3 table and column comments import (MySQL COMMENT, PostgreSQL COMMENT ON)", async () => {
    for (const [dump, dialect] of [
      [mysqlDump, "mysql"],
      [postgresqlDump, "postgresql"],
    ] as const) {
      const { document } = await importSql(dump, dialect);
      const customers = table(document, "customers");
      expect(customers.comment).toBe("People who buy");
      expect(column(customers, "email").comment).toBe("Sign-in address");
    }
  });

  test("IM-05.4 MySQL ENUM and SET values, PostgreSQL CREATE TYPE AS ENUM and arrays import", async () => {
    const mysql = await importSql(mysqlDump);
    const customers = table(mysql.document, "customers");
    expect(column(customers, "status").type).toEqual({
      name: "enum",
      params: [],
      array_dims: 0,
      values: ["active", "suspended", "closed"],
    });
    expect(column(customers, "interests").type).toEqual({
      name: "set",
      params: [],
      array_dims: 0,
      values: ["books", "music", "games"],
    });
    const postgresql = await importSql(postgresqlDump, "postgresql");
    const [orderStatus] = postgresql.document.schema.enums;
    expect(orderStatus).toMatchObject({
      name: "order_status",
      schema_id: null,
      values: [
        { name: "pending", comment: "" },
        { name: "paid", comment: "" },
        { name: "shipped", comment: "" },
      ],
    });
    const orders = table(postgresql.document, "orders");
    expect(column(orders, "status").type).toEqual({ enum_id: orderStatus!.id, array_dims: 0 });
    expect(column(orders, "status").default).toEqual({ kind: "string", value: "pending" });
    expect(column(orders, "sizes").type).toEqual({ name: "integer", params: [], array_dims: 1 });
    expect(column(table(postgresql.document, "customers"), "tags").type).toEqual({
      name: "text",
      params: [],
      array_dims: 1,
    });
  });

  test("IM-05.6 imported tables are placed as one block next to the existing tables, never at the origin", async () => {
    const client = startCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    const before = await documentOf(client);
    const right = Math.max(
      ...Object.values(before.layout.tables).map((layout) => layout.x + layout.width),
    );
    const parsed = await client.request("import.parse", { bytes: bytesOf(mysqlDump) });
    await client.request("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
    const after = await documentOf(client);
    const imported = after.schema.tables.filter(
      (candidate) => !before.schema.tables.some((existing) => existing.id === candidate.id),
    );
    expect(imported).toHaveLength(3);
    const layouts = imported.map((candidate) => after.layout.tables[candidate.id]!);
    expect(Math.min(...layouts.map((layout) => layout.x))).toBeGreaterThan(right);
    expect(new Set(layouts.map((layout) => `${layout.x},${layout.y}`)).size).toBe(3);
    client.close();

    const empty = await importSql(mysqlDump);
    const emptyLayouts = Object.values(empty.document.layout.tables);
    expect(emptyLayouts.every((layout) => layout.x > 0 && layout.y > 0)).toBe(true);
  });
});

describe("import log", () => {
  test("IM-04.1 the parse result has the counts and every warning and skipped statement with its line number", async () => {
    const { parsed } = await importSql(mysqlDump);
    expect(parsed.stats).toEqual({
      tables: 3,
      columns: 17,
      relationships: 2,
      indexes: 3,
      groups: 0,
      notes: 0,
    });
    expect(parsed.skipped.map((skipped) => skipped.line)).toEqual([68, 76, 80, 86]);
    expect(parsed.skipped.every((skipped) => skipped.statement.length > 0)).toBe(true);
    const warned = await importSql(
      "CREATE TABLE t (\n  id int,\n  changed timestamp ON UPDATE CURRENT_TIMESTAMP\n);",
    );
    expect(warned.parsed.warnings).toEqual([
      { line: 3, message: "Column t.changed: ON UPDATE CURRENT_TIMESTAMP is not kept" },
    ]);
  });

  test("IM-06.1 views, triggers, functions, procedures and INSERT statements are skipped and listed", async () => {
    const mysql = await importSql(mysqlDump);
    expect(
      mysql.parsed.skipped.map((skipped) => skipped.statement.split(" ").slice(0, 2).join(" ")),
    ).toEqual([
      "INSERT INTO",
      "CREATE VIEW",
      "CREATE DEFINER=`root`@`localhost`",
      "CREATE DEFINER=`root`@`localhost`",
    ]);
    expect(mysql.parsed.skipped[1]!.statement).toBe(
      "CREATE VIEW `customer_totals` AS SELECT 1 AS `customer_id`,1 AS `total`",
    );
    expect(mysql.parsed.skipped[2]!.statement).toContain("TRIGGER `orders_before_insert`");
    expect(mysql.parsed.skipped[3]!.statement).toContain("PROCEDURE `close_customer`");
    const postgresql = await importSql(postgresqlDump, "postgresql");
    expect(postgresql.parsed.skipped.map((skipped) => skipped.statement.slice(0, 15))).toEqual([
      "CREATE FUNCTION",
      "CREATE VIEW pub",
      "COPY public.cus",
      "CREATE TRIGGER ",
    ]);
  });

  test("IM-06.2 an input over 10 MB is refused before parsing", async () => {
    const client = startCore();
    await client.request("new", { name: "Shop", dialect: "mysql" });
    const progress: unknown[] = [];
    client.on("progress", (payload) => progress.push(payload));
    const refused = await client
      .request("import.parse", { bytes: new ArrayBuffer(10 * 1024 * 1024 + 1) })
      .catch((error: CoreRequestError) => error);
    expect(refused).toBeInstanceOf(CoreRequestError);
    expect((refused as CoreRequestError).code).toBe("too_large");
    expect(progress).toEqual([]);
    client.close();
  });
});

describe("importer edge cases", () => {
  test("IM-07.1 USING BTREE indexes import with their method", async () => {
    const { document } = await importSql(
      "CREATE TABLE t (id int NOT NULL, code varchar(10), KEY t_code (code) USING BTREE, UNIQUE KEY t_pair USING BTREE (id, code));",
    );
    expect(
      table(document, "t").indexes.map((index) => [index.name, index.kind, index.method]),
    ).toEqual([
      ["t_code", "index", "btree"],
      ["t_pair", "unique", "btree"],
    ]);
  });

  test("IM-05.1 a MySQL prefix length on an index part is kept", async () => {
    const { document } = await importSql(
      "CREATE TABLE pages (id int NOT NULL, title varchar(255) NOT NULL, body text, email varbinary(255), PRIMARY KEY (id), KEY pages_title (title(42), id DESC), UNIQUE KEY pages_email (email(10)), UNIQUE KEY pages_body (body(0)));",
    );
    const pages = table(document, "pages");
    const parts = Object.fromEntries(
      pages.indexes.map((index) => [
        index.name,
        index.parts.map((part) => ({
          ...part,
          ...("column_id" in part ? { column_id: columnName(document, part.column_id) } : {}),
        })),
      ]),
    );
    expect(parts).toEqual({
      pages_title: [
        { column_id: "pages.title", order: "asc", length: 42 },
        { column_id: "pages.id", order: "desc" },
      ],
      // A unique key on a prefix stays an index: the unique flag cannot hold a length.
      pages_email: [{ column_id: "pages.email", order: "asc", length: 10 }],
    });
    expect(column(pages, "email").unique).toBe(false);
    // A length that is not a whole number of 1 or more is dropped and the key stays a flag.
    expect(column(pages, "body").unique).toBe(true);
  });

  test("IM-05.1 a unique index over some rows is imported as a plain index", async () => {
    for (const dialect of ["postgresql", "sqlite"] as const) {
      const { parsed, document } = await importSql(
        `CREATE TABLE books (id integer PRIMARY KEY);
CREATE TABLE loans (
  id integer PRIMARY KEY,
  book_id integer REFERENCES books (id),
  member_id integer,
  returned_at text
);
CREATE UNIQUE INDEX open_loans ON loans (book_id) WHERE returned_at IS NULL;
CREATE UNIQUE INDEX open_member_loans ON loans (book_id, member_id) WHERE returned_at IS NULL;
CREATE INDEX returned_loans ON loans (member_id) WHERE returned_at IS NOT NULL;`,
        dialect,
      );
      const loans = table(document, "loans");
      expect(column(loans, "book_id").unique, dialect).toBe(false);
      expect(
        loans.indexes.map((index) => [index.name, index.kind, index.parts.length]),
        dialect,
      ).toEqual([
        ["open_loans", "index", 1],
        ["open_member_loans", "index", 2],
        ["returned_loans", "index", 1],
      ]);
      expect(
        document.schema.relationships.map((relationship) => relationship.kind),
        dialect,
      ).toEqual(["many_to_one"]);
      expect(parsed.warnings, dialect).toEqual([
        {
          line: 8,
          message:
            "Index open_loans is unique only for rows where returned_at IS NULL; it was imported as a plain index",
        },
        {
          line: 9,
          message:
            "Index open_member_loans is unique only for rows where returned_at IS NULL; it was imported as a plain index",
        },
        {
          line: 10,
          message:
            "Index returned_loans only covers rows where returned_at IS NOT NULL; it was imported for every row",
        },
      ]);
    }
  });

  test("IM-07.1 AUTO_INCREMENT on an indexed column that is not the primary key", async () => {
    const { document } = await importSql(
      "CREATE TABLE t (code char(2) NOT NULL, id int NOT NULL AUTO_INCREMENT, PRIMARY KEY (code), KEY t_id (id));",
    );
    const imported = table(document, "t");
    expect(column(imported, "id")).toMatchObject({ auto_increment: true, primary_key: false });
    expect(column(imported, "code").primary_key).toBe(true);
    expect(imported.indexes).toEqual([
      expect.objectContaining({
        name: "t_id",
        parts: [{ column_id: column(imported, "id").id, order: "asc" }],
      }),
    ]);
  });

  test("IM-07.1 a foreign key written twice is imported once", async () => {
    const { document } = await importSql(
      [
        "CREATE TABLE a (id int PRIMARY KEY);",
        "CREATE TABLE b (a_id int, CONSTRAINT one FOREIGN KEY (a_id) REFERENCES a (id), CONSTRAINT two FOREIGN KEY (a_id) REFERENCES a (id));",
        "ALTER TABLE b ADD CONSTRAINT three FOREIGN KEY (a_id) REFERENCES a (id);",
      ].join("\n"),
    );
    expect(document.schema.relationships.map((relationship) => relationship.name)).toEqual(["one"]);
  });

  test("IM-07.1 composite foreign keys", async () => {
    const { document } = await importSql(
      mysqlDump.replace(
        "-- Dump completed",
        "CREATE TABLE `shipments` (`order_id` bigint unsigned NOT NULL, `line_number` int NOT NULL, FOREIGN KEY (`order_id`, `line_number`) REFERENCES `order items` (`order_id`, `line_number`));",
      ),
    );
    const composite = document.schema.relationships.find(
      (relationship) => relationship.from.column_ids.length === 2,
    );
    expect(composite?.from.column_ids.map((columnId) => columnName(document, columnId))).toEqual([
      "shipments.order_id",
      "shipments.line_number",
    ]);
    expect(composite?.to.column_ids.map((columnId) => columnName(document, columnId))).toEqual([
      "order items.order_id",
      "order items.line_number",
    ]);
  });

  test("IM-07.1 PostgreSQL CHECK constraints", async () => {
    const { document } = await importSql(postgresqlDump, "postgresql");
    expect(table(document, "orders").checks).toEqual([
      expect.objectContaining({ name: "orders_total_check", expression: "total >= (0)::numeric" }),
    ]);
    const columnCheck = await importSql(
      "CREATE TABLE t (price numeric CONSTRAINT positive CHECK (price > 0) NOT NULL);",
      "postgresql",
    );
    expect(column(table(columnCheck.document, "t"), "price")).toMatchObject({
      nullable: false,
      checks: [expect.objectContaining({ name: "positive", expression: "price > 0" })],
    });
  });

  test("IM-07.1 multi-element array defaults", async () => {
    const { document } = await importSql(postgresqlDump, "postgresql");
    const orders = table(document, "orders");
    expect(column(orders, "sizes").default).toEqual({ kind: "string", value: "{1,2,3}" });
    expect(column(orders, "labels").default).toEqual({
      kind: "expression",
      value: "ARRAY['new'::text, 'web'::text]",
    });
  });

  test("IM-07.1 quoted identifiers with spaces", async () => {
    const mysql = await importSql(mysqlDump);
    expect(column(table(mysql.document, "order items"), "line_number").nullable).toBe(false);
    const postgresql = await importSql(postgresqlDump, "postgresql");
    const lines = table(postgresql.document, "invoice lines");
    expect(postgresql.document.schema.schemas.map((schema) => schema.name)).toEqual(["billing"]);
    expect(lines.schema_id).toBe(postgresql.document.schema.schemas[0]!.id);
    expect(lines.indexes[0]?.name).toBe("invoice lines_pkey");
  });

  test("IM-05.1 PostgreSQL columns named key, index, fulltext or spatial stay columns", async () => {
    const sql = [
      "CREATE TABLE public.film (",
      "    film_id integer NOT NULL,",
      "    key text,",
      "    index integer,",
      "    fulltext tsvector NOT NULL,",
      "    spatial point,",
      "    exclude boolean,",
      "    EXCLUDE USING gist (spatial WITH ~=)",
      ");",
      "CREATE INDEX film_fulltext_idx ON public.film USING gist (fulltext);",
    ].join("\n");
    const { parsed, document } = await importSql(sql, "postgresql");
    const film = table(document, "film");
    expect(film.columns.map((owned) => owned.name)).toEqual([
      "film_id",
      "key",
      "index",
      "fulltext",
      "spatial",
      "exclude",
    ]);
    expect(column(film, "fulltext")).toMatchObject({ type: { name: "tsvector" }, nullable: false });
    expect(film.indexes).toEqual([
      expect.objectContaining({
        name: "film_fulltext_idx",
        method: "gist",
        parts: [{ column_id: column(film, "fulltext").id, order: "asc" }],
      }),
    ]);
    expect(
      parsed.warnings.some((warning) => /fulltext|lists no columns/.test(warning.message)),
    ).toBe(false);
    // In MySQL the same words start keys and indexes.
    const mysql = await importSql(
      "CREATE TABLE film (\n  id int PRIMARY KEY,\n  body text,\n  FULLTEXT KEY film_body (body)\n);",
    );
    expect(table(mysql.document, "film").indexes).toEqual([
      expect.objectContaining({ name: "film_body", method: "fulltext" }),
    ]);
  });

  test("IM-06.1 an index on a materialized view and its CLUSTER ON are skipped and listed, not warned about", async () => {
    const sql = [
      "CREATE TABLE public.rental (rental_id integer NOT NULL, category text);",
      "CREATE MATERIALIZED VIEW public.rental_by_category AS",
      "  SELECT category, count(*) AS total FROM public.rental GROUP BY category",
      "  WITH NO DATA;",
      "CREATE UNIQUE INDEX rental_category ON public.rental_by_category USING btree (category);",
      "ALTER TABLE public.rental_by_category CLUSTER ON rental_category;",
      "CREATE INDEX missing_idx ON public.missing (id);",
    ].join("\n");
    const { parsed, document } = await importSql(sql, "postgresql");
    expect(document.schema.tables.map((owned) => owned.name)).toEqual(["rental"]);
    expect(parsed.skipped.map((skipped) => skipped.line)).toEqual([2, 5, 6]);
    expect(parsed.skipped[1]!.statement).toMatch(/^CREATE UNIQUE INDEX rental_category ON /);
    // A table that is not defined anywhere is still a warning.
    expect(parsed.warnings).toEqual([
      {
        line: 7,
        message:
          "Index missing_idx refers to table public.missing, which is not defined; it was not imported",
      },
    ]);
  });

  test("IM-06.1 default privileges and publications are neither listed nor warned about", async () => {
    const sql = [
      'CREATE TABLE "public"."posts" ("id" bigint NOT NULL);',
      'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";',
      "ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin IN SCHEMA public",
      "  GRANT ALL ON SEQUENCES TO neon_superuser WITH GRANT OPTION;",
      `CREATE PUBLICATION "supabase_realtime" WITH (publish = 'insert, update, delete');`,
      'ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";',
      'ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."posts";',
      'CREATE POLICY "Anyone can read posts" ON "public"."posts" FOR SELECT USING (true);',
    ].join("\n");
    const { parsed, document } = await importSql(sql, "postgresql");
    expect(document.schema.tables.map((owned) => owned.name)).toEqual(["posts"]);
    // A policy is part of the schema the diagram cannot hold, so it is still listed.
    expect(parsed.skipped.map((skipped) => skipped.line)).toEqual([8]);
    expect(parsed.skipped[0]!.statement).toMatch(/^CREATE POLICY /);
    expect(parsed.warnings).toEqual([]);
  });

  test("DB-03.1 a reference to a table the dump leaves out names the schema it was written with", async () => {
    const sql = [
      'CREATE TABLE "public"."profiles" ("id" "uuid" NOT NULL, "inviter_id" "uuid");',
      'ALTER TABLE ONLY "public"."profiles"',
      '  ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id");',
      'ALTER TABLE ONLY "public"."profiles"',
      '  ADD CONSTRAINT "profiles_inviter_fkey" FOREIGN KEY ("inviter_id") REFERENCES "inviters"("id");',
    ].join("\n");
    const { parsed, document } = await importSql(sql, "postgresql");
    expect(document.schema.relationships).toEqual([]);
    expect(parsed.warnings.map((warning) => warning.message)).toEqual([
      expect.stringMatching(/ refers to table auth\.users, which is not defined; /),
      expect.stringMatching(/ refers to table inviters, which is not defined; /),
    ]);
  });

  test("IM-05.5 pg_dump's ALTER INDEX ... ATTACH PARTITION is passed over without a log entry", async () => {
    const sql = [
      "CREATE TABLE public.payment (payment_id integer NOT NULL, paid_on date NOT NULL)",
      "  PARTITION BY RANGE (paid_on);",
      "CREATE TABLE public.payment_2022 (payment_id integer NOT NULL, paid_on date NOT NULL);",
      "ALTER TABLE ONLY public.payment ATTACH PARTITION public.payment_2022",
      "  FOR VALUES FROM ('2022-01-01') TO ('2023-01-01');",
      "ALTER TABLE ONLY public.payment ADD CONSTRAINT payment_pkey PRIMARY KEY (payment_id, paid_on);",
      "ALTER TABLE ONLY public.payment_2022",
      "  ADD CONSTRAINT payment_2022_pkey PRIMARY KEY (payment_id, paid_on);",
      "ALTER INDEX public.payment_pkey ATTACH PARTITION public.payment_2022_pkey;",
    ].join("\n");
    const { parsed, document } = await importSql(sql, "postgresql");
    expect(document.schema.tables.map((owned) => owned.name)).toEqual(["payment", "payment_2022"]);
    expect(parsed.skipped).toEqual([]);
    expect(parsed.warnings).toEqual([]);
  });
});

describe("what an import leaves out", () => {
  test("IM-07.1 a partitioned MySQL table comes in and the log names its first ten partitions", async () => {
    const partitions = Array.from(
      { length: 12 },
      (_, index) => `PARTITION p${index + 1} VALUES LESS THAN (${index + 1})`,
    );
    const sql = `CREATE TABLE days (id int)\nPARTITION BY RANGE (id) (${partitions.join(", ")});`;
    const { parsed, document } = await importSql(sql, "mysql");
    expect(document.schema.tables.map((owned) => owned.name)).toEqual(["days"]);
    expect(parsed.warnings).toEqual([
      {
        line: 2,
        message:
          "Table days: its partitions p1, p2, p3, p4, p5, p6, p7, p8, p9, p10 and 2 more are not kept",
      },
    ]);
  });

  test("IM-07.1 the log names the included columns of a PostgreSQL index", async () => {
    const sql = [
      'CREATE TABLE orders (id integer, number text, "Total" numeric,',
      "  CONSTRAINT orders_pkey PRIMARY KEY (id) INCLUDE (number),",
      "  UNIQUE (number, id) INCLUDE (id));",
      'CREATE INDEX orders_number ON orders (number) INCLUDE (id, "Total");',
    ].join("\n");
    const { parsed } = await importSql(sql, "postgresql");
    expect(parsed.warnings).toEqual([
      { line: 2, message: "Index orders_pkey: INCLUDE (number) is not kept" },
      { line: 3, message: "Index on orders: INCLUDE (id) is not kept" },
      { line: 4, message: "Index orders_number: INCLUDE (id, Total) is not kept" },
    ]);
  });
});

describe("applying an import", () => {
  test("IM-03.1 clashing table names are listed; Keep both renames the imported tables, Override replaces the existing ones", async () => {
    const client = startCore();
    await client.request("new", { name: "Shop", dialect: "mysql" });
    const first = await client.request("import.parse", { bytes: bytesOf(mysqlDump) });
    expect(first.conflicts).toEqual([]);
    await client.request("import.apply", { import_id: first.import_id, on_conflict: "keep_both" });
    const second = await client.request("import.parse", { bytes: bytesOf(mysqlDump) });
    expect(second.conflicts).toEqual(["customers", "orders", "order items"]);
    await client.request("import.apply", { import_id: second.import_id, on_conflict: "keep_both" });
    const kept = await documentOf(client);
    expect(kept.schema.tables.map((owned) => owned.name)).toEqual([
      "customers",
      "orders",
      "order items",
      "customers_copy",
      "orders_copy",
      "order items_copy",
    ]);
    const third = await client.request("import.parse", {
      bytes: bytesOf("CREATE TABLE customers (id int);"),
    });
    await client.request("import.apply", { import_id: third.import_id, on_conflict: "override" });
    const overridden = await documentOf(client);
    expect(overridden.schema.tables.map((owned) => owned.name)).toEqual([
      "orders",
      "order items",
      "customers_copy",
      "orders_copy",
      "order items_copy",
      "customers",
    ]);
    expect(table(overridden, "customers").columns.map((owned) => owned.name)).toEqual(["id"]);
    client.close();
  });

  test("IM-03.2 an import only adds or overrides: tables not in the import stay", async () => {
    const client = startCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    const parsed = await client.request("import.parse", {
      bytes: bytesOf("CREATE TABLE users (id int PRIMARY KEY);"),
    });
    await client.request("import.apply", { import_id: parsed.import_id, on_conflict: "override" });
    const after = await documentOf(client);
    expect(after.schema.tables.map((owned) => owned.name).sort()).toEqual(["posts", "users"]);
    client.close();
  });

  test("IM-03.3 the whole import is one undo step", async () => {
    const client = startCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    const before = await documentOf(client);
    const parsed = await client.request("import.parse", { bytes: bytesOf(mysqlDump) });
    const applied = await client.request("import.apply", {
      import_id: parsed.import_id,
      on_conflict: "override",
    });
    expect(applied.revision).toBe(1);
    expect(applied.created_ids.length).toBeGreaterThan(3);
    await client.request("undo", {});
    const undone = await documentOf(client);
    expect(undone.schema).toEqual(before.schema);
    expect(undone.layout).toEqual(before.layout);
    await client.request("redo", {});
    expect((await documentOf(client)).schema.tables).toHaveLength(5);
    client.close();
  });

  test("an applied or discarded import is gone, and a read-only diagram refuses import.apply", async () => {
    const client = startCore();
    await client.request("new", { name: "Shop", dialect: "mysql" });
    const parsed = await client.request("import.parse", {
      bytes: bytesOf("CREATE TABLE t (id int);"),
    });
    await client.request("import.discard", { import_id: parsed.import_id });
    const gone = await client
      .request("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" })
      .catch((error: CoreRequestError) => error.code);
    expect(gone).toBe("not_found");
    await client.request("open", { bytes: encodeDocument(blogDiagramFromNewerVersion()) });
    const readOnly = await client.request("import.parse", {
      bytes: bytesOf("CREATE TABLE t (id int);"),
    });
    const refused = await client
      .request("import.apply", { import_id: readOnly.import_id, on_conflict: "keep_both" })
      .catch((error: CoreRequestError) => error.code);
    expect(refused).toBe("unsupported");
    client.close();
  });
});

describe("open, progress and cancel", () => {
  test("open reads SQL into a new diagram in the detected dialect, with the import log as warnings", async () => {
    const client = startCore();
    const opened = await client.request("open", {
      bytes: bytesOf(postgresqlDump),
      name: "shop.sql",
    });
    expect(opened.read_only).toBe(false);
    expect(opened.warnings[0]).toMatch(
      /^Line 24: skipped CREATE FUNCTION public\.touch_updated_at\(\)/,
    );
    expect(opened.warnings).toHaveLength(4);
    const summary = await client.request("diagram.summary", {});
    expect(summary).toMatchObject({
      name: "shop.sql",
      dialect: "postgresql",
      tables: 3,
      relationships: 2,
    });
    const document = await documentOf(client);
    expect(Object.values(document.layout.tables).every((layout) => layout.x > 0)).toBe(true);
    const undone = await client.request("undo", {}).catch((error: CoreRequestError) => error.code);
    // Opening starts a new history: there is nothing to undo.
    expect(undone).toBe("invalid_request");
    client.close();
  });

  test("a large import reports progress with a job id and stops with cancelled when that job is cancelled", async () => {
    const client = startCore();
    await client.request("new", { name: "Big", dialect: "mysql" });
    const sql = Array.from(
      { length: 60_000 },
      (_, index) => `CREATE TABLE t${index} (id int PRIMARY KEY, name varchar(50) NOT NULL);`,
    ).join("\n");
    const jobIds: string[] = [];
    client.on("progress", (progress) => {
      if (jobIds.length === 0) {
        jobIds.push(progress.job_id);
        void client.request("cancel", { job_id: progress.job_id });
      }
    });
    const outcome = await client
      .request("import.parse", { bytes: bytesOf(sql) })
      .catch((error: CoreRequestError) => error.code);
    expect(jobIds).toHaveLength(1);
    expect(outcome).toBe("cancelled");
    const unknown = await client
      .request("cancel", { job_id: jobIds[0]! })
      .catch((error: CoreRequestError) => error.code);
    expect(unknown).toBe("not_found");
    client.close();
  });
});
