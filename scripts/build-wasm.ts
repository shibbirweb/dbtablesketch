// Builds the core's four WebAssembly modules (CR-04.1, decisions D10 and D11) from
// `crates/dbtablesketch-wasm` with `[profile.wasm-release]` and no `wasm-opt`:
//
// - `core`: without a feature, the document and every request (`WasmCore`);
// - `import`: with the `import` feature, only the import parsers (`WasmImportParser`);
// - `dbml`: with the `dbml-import` feature, only the DBML import parser (`WasmImportParser`);
// - `export`: with the `export` feature, every export but our own file and DBML (`WasmExportWriter`).
//
// The panic messages of the crates name their files without the folder cargo keeps them in, so
// the modules are smaller and the same on every machine.
//
// Each goes through the `wasm-bindgen` CLI (`--target web`) into `<out>/<module>/`: the module
// `<module>_bg.wasm`, its JavaScript glue `<module>.js` and types `<module>.d.ts`. The CLI comes
// from `WASM_BINDGEN` or `PATH` and must be the version the crate pins
// (`bun scripts/ci/install-wasm-bindgen.ts <folder>` installs it). Prints each module's size,
// gzip at level 9 as `scripts/bundle-size.ts` measures.
//
//     bun scripts/build-wasm.ts                 # into target/wasm-modules
//     bun scripts/build-wasm.ts --out <folder>
import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

import { pinnedVersionIn, versionProblem } from "./ci/wasm-bindgen-version";

/**
 * One module: its name, which names its folder and files, and the crate features it takes. With an
 * `optimizationLevel` it is built for speed in place of the profile's smallest code.
 */
export type WasmModule = { name: string; features: string[]; optimizationLevel?: number };

export const wasmModules: WasmModule[] = [
  { name: "core", features: [] },
  { name: "import", features: ["import"] },
  // Code mode reads the whole text again after every pause in typing (CM-03.6): level 2 reads it more
  // than twice as fast for 51,000 bytes more, and level 3 is no faster.
  { name: "dbml", features: ["dbml-import"], optimizationLevel: 2 },
  { name: "export", features: ["export"] },
];

export const defaultOutputFolder = join("target", "wasm-modules");

/** What cargo writes for every module: each build overwrites the one before. */
export const cargoOutputFile = join(
  "target",
  "wasm32-unknown-unknown",
  "wasm-release",
  "dbtablesketch_wasm.wasm",
);

const wasmCrateManifest = join("crates", "dbtablesketch-wasm", "Cargo.toml");

/** The folder after `--out`, or the default. */
export function outputFolderFrom(commandArguments: string[]): string {
  const outIndex = commandArguments.indexOf("--out");
  const outFolder = outIndex >= 0 ? commandArguments[outIndex + 1] : undefined;
  return outFolder || defaultOutputFolder;
}

/** The `cargo` arguments that build one module. */
export function cargoBuildArguments(wasmModule: WasmModule): string[] {
  const buildArguments = [
    "build",
    "-p",
    "dbtablesketch-wasm",
    "--profile",
    "wasm-release",
    "--target",
    "wasm32-unknown-unknown",
    "--locked",
  ];
  if (wasmModule.features.length > 0) {
    buildArguments.push("--features", wasmModule.features.join(","));
  }
  if (wasmModule.optimizationLevel !== undefined) {
    buildArguments.push(
      "--config",
      `profile.wasm-release.opt-level=${wasmModule.optimizationLevel}`,
    );
  }
  return buildArguments;
}

/**
 * The `cargo` arguments that leave `sourceFolders`, where cargo keeps the crates it downloaded,
 * out of the paths in panic messages. They hold for the WebAssembly target alone.
 */
export function shortPathArguments(sourceFolders: string[]): string[] {
  const compilerFlags = sourceFolders.map(
    (sourceFolder) => `--remap-path-prefix=${sourceFolder}/=`,
  );
  return ["--config", `target.wasm32-unknown-unknown.rustflags=${JSON.stringify(compilerFlags)}`];
}

/** The folders cargo unpacks downloaded crates into, one per registry. */
function crateSourceFolders(): string[] {
  const registryFolder = join(process.env.CARGO_HOME ?? join(homedir(), ".cargo"), "registry/src");
  return readdirSync(registryFolder)
    .sort()
    .map((registryName) => join(registryFolder, registryName));
}

/** The `wasm-bindgen` arguments that write one module and its glue into the output folder. */
export function wasmBindgenArguments(wasmModule: WasmModule, outputFolder: string): string[] {
  return [
    "--target",
    "web",
    "--out-dir",
    join(outputFolder, wasmModule.name),
    "--out-name",
    wasmModule.name,
    cargoOutputFile,
  ];
}

/** The built module file of one module in the output folder. */
export function builtModuleFile(wasmModule: WasmModule, outputFolder: string): string {
  return join(outputFolder, wasmModule.name, `${wasmModule.name}_bg.wasm`);
}

/** Bytes after gzip at level 9, the size the budgets use. */
export function gzipBytes(fileBytes: Uint8Array<ArrayBuffer>): number {
  return Bun.gzipSync(fileBytes, { level: 9 }).byteLength;
}

function run(command: string[]): void {
  console.log(`$ ${command.join(" ")}`);
  const result = Bun.spawnSync(command, { stdout: "inherit", stderr: "inherit" });
  if (result.exitCode !== 0) {
    console.error(`${command[0]} failed with exit code ${result.exitCode}.`);
    process.exit(1);
  }
}

if (import.meta.main) {
  // `--out` is read from where the script was started (apps/web's `build:wasm` passes its own
  // folder); everything else is relative to the repository root.
  const outputFolder = resolve(outputFolderFrom(process.argv.slice(2)));
  process.chdir(resolve(import.meta.dir, ".."));
  const wasmBindgen = process.env.WASM_BINDGEN ?? "wasm-bindgen";
  const pinnedVersion = pinnedVersionIn(readFileSync(wasmCrateManifest, "utf8"));
  if (!pinnedVersion) {
    console.error(`${wasmCrateManifest} does not pin wasm-bindgen exactly ("=x.y.z").`);
    process.exit(1);
  }
  const versionResult = Bun.spawnSync([wasmBindgen, "--version"], { stderr: "inherit" });
  const problem =
    versionResult.exitCode === 0
      ? versionProblem(versionResult.stdout.toString(), pinnedVersion)
      : `${wasmBindgen} --version failed; install it with bun scripts/ci/install-wasm-bindgen.ts`;
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  // Downloads the crates, so their folders are there to be named.
  run(["cargo", "fetch", "--locked", "--target", "wasm32-unknown-unknown"]);
  const pathArguments = shortPathArguments(crateSourceFolders());
  const sizes: string[] = [];
  let totalGzipBytes = 0;
  for (const wasmModule of wasmModules) {
    run(["cargo", ...cargoBuildArguments(wasmModule), ...pathArguments]);
    run([wasmBindgen, ...wasmBindgenArguments(wasmModule, outputFolder)]);
    const fileBytes = await Bun.file(builtModuleFile(wasmModule, outputFolder)).bytes();
    const moduleGzipBytes = gzipBytes(fileBytes);
    totalGzipBytes += moduleGzipBytes;
    sizes.push(
      `${wasmModule.name}: ${fileBytes.byteLength} bytes, ${moduleGzipBytes} bytes gzip level 9`,
    );
  }
  console.log(`WebAssembly modules in ${outputFolder}:`);
  for (const size of sizes) {
    console.log(`  ${size}`);
  }
  console.log(`  total: ${totalGzipBytes} bytes gzip level 9`);
}
