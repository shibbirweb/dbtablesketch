import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { installedPackages, isAllowed, licenseOf, licenseProblems } from "./licenses";

describe("licenses", () => {
  test("DR-02.6 permissive and GPL-family licenses are allowed", () => {
    for (const license of [
      "MIT",
      "ISC",
      "Apache-2.0",
      "BSD-3-Clause",
      "MPL-2.0",
      "OFL-1.1",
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

describe("finding installed packages", () => {
  function writePackage(folder: string, name: string, license: string): void {
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, "package.json"),
      JSON.stringify({ name, version: "1.0.0", license }),
    );
  }

  test("DR-02.6 the hoisted layout is read, nested copies included", () => {
    const nodeModules = join(mkdtempSync(join(tmpdir(), "licenses-hoisted-")), "node_modules");
    writePackage(join(nodeModules, "left"), "left", "MIT");
    writePackage(join(nodeModules, "@scope", "right"), "@scope/right", "ISC");
    writePackage(join(nodeModules, "left", "node_modules", "nested"), "nested", "SSPL-1.0");
    writePackage(join(nodeModules, ".old_modules-1", "stale"), "stale", "SSPL-1.0");
    const names = installedPackages(nodeModules)
      .map((found) => found.name)
      .sort();
    expect(names).toEqual(["@scope/right", "left", "nested"]);
  });

  test("DR-02.6 the isolated layout is read through its store, each package once", () => {
    const nodeModules = join(mkdtempSync(join(tmpdir(), "licenses-isolated-")), "node_modules");
    const store = join(nodeModules, ".bun");
    const leftFolder = join(store, "left@1.0.0", "node_modules", "left");
    const rightFolder = join(store, "@scope+right@1.0.0", "node_modules", "@scope", "right");
    writePackage(leftFolder, "left", "MIT");
    writePackage(rightFolder, "@scope/right", "BUSL-1.1");
    mkdirSync(join(nodeModules, "@scope"), { recursive: true });
    symlinkSync(leftFolder, join(nodeModules, "left"));
    symlinkSync(rightFolder, join(nodeModules, "@scope", "right"));
    symlinkSync(rightFolder, join(store, "left@1.0.0", "node_modules", "right-link"));
    const packages = installedPackages(nodeModules);
    expect(packages.map((found) => found.name).sort()).toEqual(["@scope/right", "left"]);
    expect(licenseProblems(packages, {})).toEqual([
      "@scope/right@1.0.0: BUSL-1.1 is not on the allow list",
    ]);
  });
});
