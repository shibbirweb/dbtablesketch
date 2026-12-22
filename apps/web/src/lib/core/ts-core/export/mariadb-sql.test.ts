// DB-11.2: MariaDB's own SQL writer. The Rust core gives the same bytes
// (crates/dbtablesketch-core/src/export/sql/tests.rs), and CI's `sql` job runs both exports on
// MariaDB (./sql-on-databases.test.ts).
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import libraryDump from "../import/sql/fixtures/mariadb-dump/library.sql?raw";
import { createTypescriptCore } from "../index";
import { mariadbHardCases } from "./mariadb-hard-cases";

async function exportedSql(bytes: ArrayBuffer): Promise<string> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes, name: "Diagram" });
  const exported = await client.request("export", {
    format: "sql",
    scope: "all",
    options: { include_records: true },
  });
  client.close();
  return new TextDecoder().decode(exported.bytes);
}

describe("MariaDB SQL export", () => {
  test("DB-11.2 MariaDB's own types and uuid() export as written", async () => {
    const text = await exportedSql(new TextEncoder().encode(libraryDump).buffer as ArrayBuffer);
    expect(text).toContain("`id` uuid NOT NULL DEFAULT uuid()");
    expect(text).toContain("`ip_address` inet6 NOT NULL");
    expect(text).not.toContain("(uuid())");
  });

  test("DB-11.2 checks and indexes are written the way MariaDB takes them", async () => {
    expect(await exportedSql(encodeDocument(mariadbHardCases()))).toBe(
      [
        "-- Hard cases",
        "-- SQL for mariadb, exported from DBTableSketch",
        "",
        "CREATE TABLE `visits` (",
        "  `id` uuid NOT NULL DEFAULT uuid(),",
        "  `address` inet6 NOT NULL,",
        "  `rating` int NOT NULL COMMENT 'One to five' CHECK (rating between 1 and 5),",
        "  `pages` int NOT NULL COMMENT 'Pages seen',",
        "  `seconds` int NOT NULL,",
        "  `label` varchar(40) NOT NULL DEFAULT (concat('a', 'b')),",
        "  PRIMARY KEY (`id`),",
        "  CONSTRAINT `pages_positive` CHECK (pages > 0),",
        "  CHECK (seconds >= 0),",
        "  CONSTRAINT `seconds_in_a_day` CHECK (seconds < 86400),",
        "  CHECK (pages <= seconds),",
        "  KEY `visits_address_index` (`address`)",
        ");",
        "-- Index visits_label lower on visits is on an expression, which MariaDB does not index, so it is not written",
        "",
        "INSERT INTO `visits` (`address`, `rating`, `pages`, `seconds`) VALUES",
        "  ('::1', 5, 2, 60);",
        "",
      ].join("\n"),
    );
  });

  test("DB-11.2 MySQL keeps its own form of the same diagram", async () => {
    const text = await exportedSql(encodeDocument(mariadbHardCases("mysql")));
    expect(text).toContain("`id` uuid NOT NULL DEFAULT (uuid()),");
    expect(text).toContain(
      "`rating` int NOT NULL CHECK (rating between 1 and 5) COMMENT 'One to five',",
    );
    expect(text).toContain(
      "`pages` int NOT NULL CONSTRAINT `pages_positive` CHECK (pages > 0) COMMENT 'Pages seen',",
    );
    expect(text).toContain("KEY `visits_label\nlower` ((lower(label)))");
    expect(text).not.toContain("-- Index");
  });
});
