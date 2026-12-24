import type { Dialect } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { driverOfDialect } from "#lib/features/diagrams/driver-link.ts";

import { dbmlLinkOf } from "./dbml-link.ts";
import { longestLinkLength } from "./longest-link.ts";
import { readDiagramLink } from "./diagram-link.ts";

const appAddress = "https://example.com/app/";

describe("a link to the code", () => {
  test("CM-11.1 it is read back as the same text and database, for every database", () => {
    const code =
      "// 100% & more: a+b #1 ?x=y\r\nTable users {\n  id int [pk, note: 'é 😀 \"q\" <b>']\n}\n\n";
    for (const dialect of Object.keys(driverOfDialect) as Dialect[]) {
      const link = dbmlLinkOf(code, dialect, appAddress)!;
      expect(link.startsWith(`${appAddress}?driver=`)).toBe(true);
      expect(link).toMatch(/^[!-~]+$/);
      expect(readDiagramLink(new URL(link))).toEqual({
        kind: "dbml",
        text: code,
        dialect,
        unknownDriver: null,
      });
    }
  });

  test("CM-11.1 the database is named as other links name it", () => {
    expect(dbmlLinkOf("Table a {}", "postgresql", appAddress)).toBe(
      `${appAddress}?driver=pgsql#dbml=Table%20a%20%7B%7D`,
    );
  });

  test("CM-11.2 one longer than 64000 characters is not made, counted as it is written", () => {
    const start = dbmlLinkOf("", "mysql", appAddress)!;
    const room = longestLinkLength - start.length;
    expect(dbmlLinkOf("a".repeat(room), "mysql", appAddress)).toHaveLength(longestLinkLength);
    expect(dbmlLinkOf("a".repeat(room + 1), "mysql", appAddress)).toBeNull();
    expect(dbmlLinkOf("\n".repeat(room / 2), "mysql", appAddress)).toBeNull();
  });
});
