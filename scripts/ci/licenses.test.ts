import { describe, expect, test } from "bun:test";

import { isAllowed, licenseOf, licenseProblems } from "./licenses";

describe("licenses", () => {
  test("DR-02.6 permissive and GPL-family licenses are allowed", () => {
    for (const license of [
      "MIT",
      "ISC",
      "Apache-2.0",
      "BSD-3-Clause",
      "MPL-2.0",
      "AGPL-3.0-only",
    ]) {
      expect(isAllowed(license)).toBe(true);
    }
  });

  test("DR-02.6 licenses that AGPL-3.0 cannot use are refused", () => {
    for (const license of [
      "GPL-2.0-only",
      "SSPL-1.0",
      "BUSL-1.1",
      "CC-BY-NC-4.0",
      "UNLICENSED",
      "",
    ]) {
      expect(isAllowed(license)).toBe(false);
    }
  });

  test("DR-02.6 SPDX expressions: OR needs one allowed side, AND needs both", () => {
    expect(isAllowed("(MIT OR GPL-2.0-only)")).toBe(true);
    expect(isAllowed("(MIT AND CC-BY-4.0)")).toBe(true);
    expect(isAllowed("(MIT AND SSPL-1.0)")).toBe(false);
    expect(isAllowed("GPL-3.0+")).toBe(true);
  });

  test("DR-02.6 the license field is read in all its package.json forms", () => {
    expect(licenseOf({ license: "MIT" })).toBe("MIT");
    expect(licenseOf({ license: { type: "ISC" } })).toBe("ISC");
    expect(licenseOf({ licenses: [{ type: "MIT" }, { type: "Apache-2.0" }] })).toBe(
      "(MIT OR Apache-2.0)",
    );
    expect(licenseOf({})).toBe("");
  });

  test("DR-02.6 a package outside the allow list fails unless it has an exception with a reason", () => {
    const packages = [
      { name: "fine", version: "1.0.0", license: "MIT" },
      { name: "closed", version: "2.0.0", license: "SSPL-1.0" },
    ];
    expect(licenseProblems(packages, {})).toEqual([
      "closed@2.0.0: SSPL-1.0 is not on the allow list",
    ]);
    expect(licenseProblems(packages, { closed: "dev only, never shipped" })).toEqual([]);
  });
});
