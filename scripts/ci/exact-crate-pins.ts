// Fails when a crate that must be pinned exactly is required with anything but `=x.y.z`, or when
// `Cargo.lock` holds another version of it or more than one (decision D3, CR-03.12: an upgrade
// can change what an imported file reads as, so it is a deliberate change, checked by the SQL
// fixture counts and the DBML fixtures, never a side effect of `cargo update`).
//
//     bun scripts/ci/exact-crate-pins.ts
//
// AC: CR-03.12

/** Crates required with an exact version everywhere they appear. Each one and why. */
export const exactlyPinnedCrates: { name: string; reason: string }[] = [
  {
    name: "logos",
    reason: "code mode's lexer (D15); its upgrades can change what a text reads as",
  },
  {
    name: "rowan",
    reason: "code mode's lossless tree (D15); its upgrades can change what a text reads as",
  },
  {
    name: "sqlparser",
    reason: "the SQL importer's parser (D3); its upgrades change parse results",
  },
  {
    name: "ts-rs",
    reason: "writes the protocol types (CR-03.13); its upgrades change the generated TypeScript",
  },
  {
    name: "wasm-bindgen",
    reason:
      "the WebAssembly modules' bindings (CR-04.1); the wasm-bindgen CLI must be this same version",
  },
];

/** One `Cargo.toml` to check: its path for messages and its text. */
export type Manifest = { path: string; text: string };

type TomlTable = Record<string, unknown>;

const exactRequirement = /^=\d+\.\d+\.\d+$/;

function isTable(value: unknown): value is TomlTable {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Every dependency table of a manifest with the name it is reported under. */
function dependencyTables(manifest: TomlTable): [string, TomlTable][] {
  const kinds = ["dependencies", "dev-dependencies", "build-dependencies"];
  const tables: [string, TomlTable][] = [];
  for (const kind of kinds) {
    if (isTable(manifest[kind])) {
      tables.push([kind, manifest[kind]]);
    }
  }
  if (isTable(manifest.target)) {
    for (const [platform, platformTable] of Object.entries(manifest.target)) {
      for (const kind of kinds) {
        if (isTable(platformTable) && isTable(platformTable[kind])) {
          tables.push([`target.${platform}.${kind}`, platformTable[kind]]);
        }
      }
    }
  }
  if (isTable(manifest.workspace) && isTable(manifest.workspace.dependencies)) {
    tables.push(["workspace.dependencies", manifest.workspace.dependencies]);
  }
  return tables;
}

/** The problems with every pinned crate's requirements and lock entries; empty when all hold. */
export function pinProblems(manifests: Manifest[], lockText: string): string[] {
  const problems: string[] = [];
  const pinnedNames = new Set(exactlyPinnedCrates.map((pinned) => pinned.name));
  const pinnedVersions = new Map<string, Set<string>>();
  for (const { path, text } of manifests) {
    const manifest = Bun.TOML.parse(text) as TomlTable;
    for (const [tableName, table] of dependencyTables(manifest)) {
      for (const [key, declaration] of Object.entries(table)) {
        const crateName =
          isTable(declaration) && typeof declaration.package === "string"
            ? declaration.package
            : key;
        if (!pinnedNames.has(crateName)) {
          continue;
        }
        if (isTable(declaration) && declaration.workspace === true) {
          continue;
        }
        const requirement = isTable(declaration) ? declaration.version : declaration;
        if (typeof requirement !== "string" || !exactRequirement.test(requirement)) {
          problems.push(
            `${path} [${tableName}] requires ${crateName} as ${JSON.stringify(requirement ?? null)}; it must be pinned exactly, as "=x.y.z"`,
          );
          continue;
        }
        const versions = pinnedVersions.get(crateName) ?? new Set<string>();
        versions.add(requirement.slice(1));
        pinnedVersions.set(crateName, versions);
      }
    }
  }
  const lock = Bun.TOML.parse(lockText) as { package?: { name: string; version: string }[] };
  for (const { name } of exactlyPinnedCrates) {
    const lockedVersions = (lock.package ?? [])
      .filter((lockedPackage) => lockedPackage.name === name)
      .map((lockedPackage) => lockedPackage.version);
    const required = [...(pinnedVersions.get(name) ?? [])];
    if (required.length > 1) {
      problems.push(`${name} is pinned to more than one version: ${required.sort().join(", ")}`);
    }
    if (lockedVersions.length > 1) {
      problems.push(`Cargo.lock holds ${name} more than once: ${lockedVersions.join(", ")}`);
    }
    for (const lockedVersion of lockedVersions) {
      if (required.length > 0 && !required.includes(lockedVersion)) {
        problems.push(
          `Cargo.lock holds ${name} ${lockedVersion}, but the manifests pin ${required.join(", ")}`,
        );
      }
    }
  }
  return problems;
}

if (import.meta.main) {
  const manifestPaths = ["Cargo.toml"];
  for await (const path of new Bun.Glob("crates/*/Cargo.toml").scan(".")) {
    manifestPaths.push(path);
  }
  const manifests = await Promise.all(
    manifestPaths.sort().map(async (path) => ({ path, text: await Bun.file(path).text() })),
  );
  const problems = pinProblems(manifests, await Bun.file("Cargo.lock").text());
  if (problems.length > 0) {
    for (const problem of problems) {
      console.error(problem);
    }
    process.exit(1);
  }
  console.log(
    `Exactly pinned: ${exactlyPinnedCrates.map((pinned) => pinned.name).join(", ")} (${manifests.length} manifests, Cargo.lock).`,
  );
}
