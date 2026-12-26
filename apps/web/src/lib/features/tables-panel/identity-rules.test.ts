// SQL Server's identity rules in the Tables list (CO-07): the types that take one, as the core's
// catalog marks them, and what the seed and increment fields accept.
import type { TypeCatalog } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import catalogText from "../../../../../../packages/core-protocol/fixtures/catalog/sqlserver.json?raw";
import { identityMessages } from "#lib/i18n/identity-messages.ts";

import { canBeIdentity, enteredIdentity, identityOf } from "./identity-rules.ts";

describe("identity rules", () => {
  test("CO-07.1 the types are those the core's catalog marks, by name and alias", () => {
    const catalog = JSON.parse(catalogText) as TypeCatalog;
    expect(catalog.types.length).toBeGreaterThan(20);
    for (const catalogType of catalog.types) {
      for (const typeName of [catalogType.name, ...catalogType.aliases]) {
        expect(canBeIdentity(typeName), typeName).toBe(catalogType.supports.includes("identity"));
      }
    }
  });

  test("CO-07.1 a decimal takes an identity only without decimals", () => {
    for (const typeText of ["decimal(10,0)", "numeric(18, 0)", "decimal(9)", "DECIMAL"]) {
      expect(canBeIdentity(typeText), typeText).toBe(true);
    }
    for (const typeText of ["decimal(10,2)", "numeric(18, 4)", "int[]", "nvarchar(max)", ""]) {
      expect(canBeIdentity(typeText), typeText).toBe(false);
    }
  });

  test("CO-07.2 the fields take whole numbers, below 0 too, and refuse an increment of 0", () => {
    expect(enteredIdentity(" 100 ", "5")).toEqual({ identity: { seed: 100, increment: 5 } });
    expect(enteredIdentity("-1", "-2")).toEqual({ identity: { seed: -1, increment: -2 } });
    expect(enteredIdentity("0", "+1")).toEqual({ identity: { seed: 0, increment: 1 } });
    for (const seedText of ["", "1.5", "1e3", "one", "99999999999999999999"]) {
      expect(enteredIdentity(seedText, "1"), seedText).toEqual({
        refusedField: "seed",
        reason: identityMessages.seedNotWhole,
      });
    }
    expect(enteredIdentity("1", "2.5")).toEqual({
      refusedField: "increment",
      reason: identityMessages.incrementNotWhole,
    });
    for (const incrementText of ["0", "-0"]) {
      expect(enteredIdentity("1", incrementText)).toEqual({
        refusedField: "increment",
        reason: identityMessages.incrementIsZero,
      });
    }
  });

  test("CO-07.2 a file's column with one of the two fields shows the numbers it counts by", () => {
    expect(identityOf({ auto_increment: true, identity: null })).toEqual({ seed: 1, increment: 1 });
    const identity = { seed: 100, increment: 5 };
    expect(identityOf({ auto_increment: false, identity })).toEqual(identity);
    expect(identityOf({ auto_increment: false, identity: null })).toBeNull();
  });
});
