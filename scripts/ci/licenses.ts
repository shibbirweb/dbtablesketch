// Fails when an installed JavaScript package has a license that is not AGPL-compatible
// (AGENTS.md: only AGPL-compatible dependencies). Exceptions need a reason in
// license-exceptions.json. Rust crates get cargo-deny once they have dependencies (Phase 1b).
//
//     bun scripts/ci/licenses.ts
import { existsSync, readdirSync, readFileSync } from "node:fs";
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

/** Every package under node_modules, nested ones included. */
function installedPackages(folder: string): InstalledPackage[] {
  if (!existsSync(folder)) {
    return [];
  }
  const found: InstalledPackage[] = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) {
      continue;
    }
    const packageFolders = entry.name.startsWith("@")
      ? readdirSync(join(folder, entry.name)).map((name) => join(folder, entry.name, name))
      : [join(folder, entry.name)];
    for (const packageFolder of packageFolders) {
      const manifestPath = join(packageFolder, "package.json");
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
      found.push(...installedPackages(join(packageFolder, "node_modules")));
    }
  }
  return found;
}

if (import.meta.main) {
  const exceptionsPath = join(import.meta.dir, "license-exceptions.json");
  const exceptions = JSON.parse(readFileSync(exceptionsPath, "utf8")) as Record<string, string>;
  const packages = installedPackages("node_modules");
  const problems = licenseProblems(packages, exceptions);
  if (problems.length > 0) {
    console.error(`License problems:\n${problems.join("\n")}`);
    process.exit(1);
  }
  console.log(`${packages.length} installed packages have AGPL-compatible licenses.`);
}
