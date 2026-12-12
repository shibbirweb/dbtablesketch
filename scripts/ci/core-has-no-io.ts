// Fails when `dbtablesketch-core` depends on a crate that does I/O or brings a runtime
// (AGENTS.md, Architecture, decision D17: the core is pure logic, never axum, sqlx or the like).
// Only normal dependencies count; dev dependencies may read files in tests.
//
//     bun scripts/ci/core-has-no-io.ts
//
// AC: CR-03.11

/** Crates the core must never depend on, judged by exact crate name. Each one and why. */
export const ioCrateNames = new Set([
  "async-std", // async runtime with file system and network access
  "axum", // the HTTP server framework (the server crate's job)
  "hyper", // HTTP implementation
  "mio", // OS event loop, the base of tokio's I/O
  "postgres", // database driver
  "reqwest", // HTTP client
  "rusqlite", // database driver
  "smol", // async runtime
  "sqlx", // database access (the server's adapters)
  "tokio", // async runtime with file system and network access
  "tower", // service middleware for servers
  "ureq", // HTTP client
]);

/** The I/O crates listed by `cargo tree --prefix none` output, each once, sorted. */
export function ioCratesIn(cargoTreeOutput: string): string[] {
  const found = new Set<string>();
  for (const line of cargoTreeOutput.split("\n")) {
    const crateName = line.trim().split(/\s+/)[0] ?? "";
    if (ioCrateNames.has(crateName)) {
      found.add(crateName);
    }
  }
  return [...found].sort();
}

if (import.meta.main) {
  const result = Bun.spawnSync(
    ["cargo", "tree", "-p", "dbtablesketch-core", "-e", "normal", "--prefix", "none", "--locked"],
    { stderr: "inherit" },
  );
  if (result.exitCode !== 0) {
    console.error("cargo tree failed.");
    process.exit(1);
  }
  const found = ioCratesIn(result.stdout.toString());
  if (found.length > 0) {
    console.error(`dbtablesketch-core depends on I/O crates: ${found.join(", ")}`);
    process.exit(1);
  }
  console.log("dbtablesketch-core has no I/O crate among its dependencies.");
}
