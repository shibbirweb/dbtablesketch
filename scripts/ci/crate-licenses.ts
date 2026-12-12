// Fails when a Rust crate in the dependency graph has a license that is not AGPL-compatible
// (AGENTS.md: only AGPL-compatible dependencies). Uses the same allow list as the JavaScript
// packages (licenses.ts), read from `cargo metadata`.
//
//     bun scripts/ci/crate-licenses.ts
import { isAllowed } from "./licenses";

export type CrateMetadata = {
  packages: { name: string; version: string; license: string | null; source: string | null }[];
};

/** Crates (not the workspace's own, which have no source) whose license is missing or not allowed. */
export function crateLicenseProblems(metadata: CrateMetadata): string[] {
  return metadata.packages
    .filter((crate) => crate.source !== null)
    .filter((crate) => {
      if (!crate.license) {
        return true;
      }
      // Older crates write "MIT/Apache-2.0" for "MIT OR Apache-2.0".
      return !isAllowed(crate.license.replaceAll("/", " OR "));
    })
    .map(
      (crate) =>
        `${crate.name}@${crate.version}: ${crate.license ?? "no license"} is not on the allow list`,
    );
}

if (import.meta.main) {
  const result = Bun.spawnSync(["cargo", "metadata", "--format-version", "1", "--locked"], {
    stderr: "inherit",
  });
  if (result.exitCode !== 0) {
    console.error("cargo metadata failed.");
    process.exit(1);
  }
  const metadata = JSON.parse(result.stdout.toString()) as CrateMetadata;
  const problems = crateLicenseProblems(metadata);
  if (problems.length > 0) {
    console.error(`Crate license problems:\n${problems.join("\n")}`);
    process.exit(1);
  }
  const crateCount = metadata.packages.filter((crate) => crate.source !== null).length;
  console.log(`${crateCount} crates have AGPL-compatible licenses.`);
}
