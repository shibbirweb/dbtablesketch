// The TypeScript protocol types in `packages/core-protocol/src/generated/` are written by `ts-rs`
// from the Rust core's types (CR-03.13): the `export_bindings_*` tests of `dbtablesketch-core`,
// built with its `typescript` feature. This script generates them afresh into `target/` and fails
// when the committed files differ (a changed, missing or left over file), or rewrites the
// committed folder with `--write`.
//
//     bun scripts/ci/generated-protocol-types.ts          # check
//     bun scripts/ci/generated-protocol-types.ts --write  # regenerate the committed files
//
// AC: CR-03.13
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const repositoryRoot = join(import.meta.dir, "..", "..");

/** The committed generated files, relative to the repository root. */
export const generatedFolder = "packages/core-protocol/src/generated";

/** Where the check generates its fresh copy (ignored by git with the rest of `target/`). */
const freshGenerationFolder = "target/generated-protocol-types";

/** The command that writes the files, for messages. */
export const writeCommand = "bun scripts/ci/generated-protocol-types.ts --write";

/** Each file whose committed text is not what a fresh generation writes, as a message, sorted. */
export function generatedTypeDifferences(
  committedFiles: Map<string, string>,
  freshFiles: Map<string, string>,
): string[] {
  const fileNames = [...new Set([...committedFiles.keys(), ...freshFiles.keys()])].sort();
  const differences: string[] = [];
  for (const fileName of fileNames) {
    const committedText = committedFiles.get(fileName);
    const freshText = freshFiles.get(fileName);
    if (committedText === undefined) {
      differences.push(`${fileName} is generated but not committed`);
    } else if (freshText === undefined) {
      differences.push(`${fileName} is committed but no Rust type generates it any more`);
    } else if (committedText !== freshText) {
      differences.push(`${fileName} differs from what its Rust type generates`);
    }
  }
  return differences;
}

/** The `.ts` files of a folder by name, with their text; empty when the folder is missing. */
function readTypeFiles(folder: string): Map<string, string> {
  const files = new Map<string, string>();
  if (!existsSync(folder)) {
    return files;
  }
  for (const fileName of readdirSync(folder).sort()) {
    if (fileName.endsWith(".ts")) {
      files.set(fileName, readFileSync(join(folder, fileName), "utf8"));
    }
  }
  return files;
}

/** Empties `folder` and runs the core's `export_bindings` tests with it as the export folder. */
function generateInto(folder: string): void {
  rmSync(folder, { recursive: true, force: true });
  const result = Bun.spawnSync(
    [
      "cargo",
      "test",
      "-p",
      "dbtablesketch-core",
      "--features",
      "typescript",
      "--locked",
      "--lib",
      "export_bindings",
    ],
    {
      cwd: repositoryRoot,
      env: { ...process.env, TS_RS_EXPORT_DIR: folder },
      stdout: "ignore",
      stderr: "inherit",
    },
  );
  if (result.exitCode !== 0) {
    console.error("Generating the protocol types failed (cargo test --features typescript).");
    process.exit(1);
  }
}

if (import.meta.main) {
  const committedFolder = join(repositoryRoot, generatedFolder);
  if (process.argv.includes("--write")) {
    generateInto(committedFolder);
    console.log(`Wrote ${readTypeFiles(committedFolder).size} files to ${generatedFolder}.`);
    process.exit(0);
  }
  const freshFolder = join(repositoryRoot, freshGenerationFolder);
  generateInto(freshFolder);
  const differences = generatedTypeDifferences(
    readTypeFiles(committedFolder),
    readTypeFiles(freshFolder),
  );
  if (differences.length > 0) {
    console.error(
      `The protocol types in ${generatedFolder} do not match their Rust source:\n${differences.join("\n")}\nRun \`${writeCommand}\` and commit the result.`,
    );
    process.exit(1);
  }
  console.log(
    `The ${readTypeFiles(committedFolder).size} protocol type files match their Rust source.`,
  );
}
