// Fails when an installed JavaScript package has a license that is not AGPL-compatible
// (AGENTS.md: only AGPL-compatible dependencies). Exceptions need a reason in
// license-exceptions.json. Rust crates get cargo-deny once they have dependencies (Phase 1b).
//
//     bun scripts/ci/licenses.ts
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";

/** SPDX identifiers we accept: permissive licenses and the GPL family that AGPL-3.0 can use. */
export const allowedLicenses = new Set([
  "0BSD",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "CC-BY-3.0",
  "CC-BY-4.0",
  "CC0-1.0",
  "ISC",
  "MIT",
  "MIT-0",
  "MPL-2.0",
  "Python-2.0",
  "Unicode-3.0",
  "Unicode-DFS-2016",
  "Unlicense",
  "Zlib",
  "LGPL-2.1-or-later",
  "LGPL-3.0-only",
  "LGPL-3.0-or-later",
  "GPL-3.0-only",
  "GPL-3.0-or-later",
  "AGPL-3.0-only",
  "AGPL-3.0-or-later",
]);

/** Whether an SPDX expression is acceptable: `OR` needs one allowed side, `AND` needs both. */
export function isAllowed(expression: string): boolean {
  const trimmed = expression
    .trim()
    .replace(/^\((.*)\)$/, "$1")
    .trim();
  if (/\s+OR\s+/i.test(trimmed)) {
    return trimmed.split(/\s+OR\s+/i).some(isAllowed);
  }
  if (/\s+AND\s+/i.test(trimmed)) {
    return trimmed.split(/\s+AND\s+/i).every(isAllowed);
  }
  return allowedLicenses.has(trimmed.replace(/\+$/, "-or-later"));
}

type PackageJson = {
  name?: string;
  version?: string;
  license?: string | { type?: string };
  licenses?: { type?: string }[];
};

/** The license expression a package.json declares, or an empty string when it has none. */
export function licenseOf(manifest: PackageJson): string {
  if (typeof manifest.license === "string") {
    return manifest.license;
  }
  if (manifest.license?.type) {
    return manifest.license.type;
  }
  const types = (manifest.licenses ?? []).map((entry) => entry.type ?? "").filter(Boolean);
  return types.length > 0 ? `(${types.join(" OR ")})` : "";
}

export type InstalledPackage = { name: string; version: string; license: string };

/** Packages whose license is not allowed and that have no listed exception. */
export function licenseProblems(
  packages: InstalledPackage[],
  exceptions: Record<string, string>,
): string[] {
  return packages
    .filter((installed) => !isAllowed(installed.license) && !exceptions[installed.name])
    .map(
      (installed) =>
        `${installed.name}@${installed.version}: ${installed.license || "no license"} is not on the allow list`,
    );
}

/**
 * Every installed package, each real folder counted once. Handles both layouts Bun uses: the
 * hoisted one (packages directly in node_modules, nested node_modules for duplicates) and the
 * isolated one (real folders in node_modules/.bun/<name>@<version>/node_modules/, with
 * symlinks everywhere else). Symlinks are followed; leftovers such as .old_modules-* are not.
 */
export function installedPackages(nodeModules: string): InstalledPackage[] {
  const found: InstalledPackage[] = [];
  const seenFolders = new Set<string>();

  function readPackage(packageFolder: string): void {
    if (!existsSync(packageFolder) || !statSync(packageFolder).isDirectory()) {
      return;
    }
    const realFolder = realpathSync(packageFolder);
    if (seenFolders.has(realFolder)) {
      return;
    }
    seenFolders.add(realFolder);
    const manifestPath = join(realFolder, "package.json");
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as PackageJson;
      if (manifest.name && manifest.version) {
        found.push({
          name: manifest.name,
          version: manifest.version,
          license: licenseOf(manifest),
        });
      }
    }
    walkModules(join(realFolder, "node_modules"));
  }

  function walkModules(folder: string): void {
    if (!existsSync(folder)) {
      return;
    }
    for (const name of readdirSync(folder)) {
      if (name === ".bun") {
        for (const storeEntry of readdirSync(join(folder, name))) {
          walkModules(join(folder, name, storeEntry, "node_modules"));
        }
      } else if (name.startsWith("@")) {
        for (const scoped of readdirSync(join(folder, name))) {
          readPackage(join(folder, name, scoped));
        }
      } else if (!name.startsWith(".")) {
        readPackage(join(folder, name));
      }
    }
  }

  walkModules(nodeModules);
  return found;
}

if (import.meta.main) {
  const exceptionsPath = join(import.meta.dir, "license-exceptions.json");
  const exceptions = JSON.parse(readFileSync(exceptionsPath, "utf8")) as Record<string, string>;
  const packages = installedPackages("node_modules");
  if (packages.length === 0) {
    console.error("No installed packages found in node_modules; run bun install first.");
    process.exit(1);
  }
  const problems = licenseProblems(packages, exceptions);
  if (problems.length > 0) {
    console.error(`License problems:\n${problems.join("\n")}`);
    process.exit(1);
  }
  console.log(`${packages.length} installed packages have AGPL-compatible licenses.`);
}
