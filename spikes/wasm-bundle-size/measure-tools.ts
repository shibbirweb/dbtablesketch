// What every measuring script of the spike shares: the tools in
// `~/prefetch/dbtablesketch/wasm-bundle-size/tools/`, the wasm-opt feature flags, running a
// command, and the served sizes (gzip level 9, brotli quality 11). Moved here from
// `build-and-measure.ts` in part 2, so the core module's scripts reuse them.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync, constants as zlibConstants } from "node:zlib";

export const toolsFolder = join(
  homedir(),
  "prefetch",
  "dbtablesketch",
  "wasm-bundle-size",
  "tools",
);
export const wasmBindgenPath = join(toolsFolder, "bin", "wasm-bindgen");
export const twiggyPath = join(toolsFolder, "bin", "twiggy");
export const wasmOptPath = join(
  toolsFolder,
  "binaryen",
  "node_modules",
  "binaryen",
  "bin",
  "wasm-opt",
);
/**
 * The features rustc 1.100 enables for `wasm32-unknown-unknown` by default (`rustc --print cfg`);
 * wasm-bindgen drops the target features section, so wasm-opt is told them.
 */
export const wasmFeatureFlags = [
  "--enable-bulk-memory",
  "--enable-bulk-memory-opt",
  "--enable-multivalue",
  "--enable-mutable-globals",
  "--enable-nontrapping-float-to-int",
  "--enable-reference-types",
  "--enable-sign-ext",
];
/** Build B's Cargo profile (part 1), as environment variables; `opt-level` is given separately. */
export function smallestProfileEnvironment(
  optimizationLevel: string,
  keepsNames = false,
): Record<string, string> {
  return {
    CARGO_PROFILE_RELEASE_OPT_LEVEL: optimizationLevel,
    CARGO_PROFILE_RELEASE_LTO: "true",
    CARGO_PROFILE_RELEASE_CODEGEN_UNITS: "1",
    CARGO_PROFILE_RELEASE_PANIC: "abort",
    CARGO_PROFILE_RELEASE_STRIP: keepsNames ? "false" : "true",
  };
}

/** Runs a command in `workingFolder` and returns its standard output, or throws its error. */
export function runCommand(
  command: string[],
  workingFolder: string,
  environment: Record<string, string> = {},
): string {
  const result = Bun.spawnSync(command, {
    cwd: workingFolder,
    env: { ...process.env, ...environment },
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(`${command.join(" ")} failed:\n${result.stderr.toString().slice(-4000)}`);
  }
  return result.stdout.toString();
}

export function secondsSince(started: number): number {
  return (performance.now() - started) / 1000;
}

export function gzipBytes(bytes: Uint8Array<ArrayBuffer>): number {
  return Bun.gzipSync(bytes, { level: 9 }).length;
}

export function brotliBytes(bytes: Uint8Array<ArrayBuffer>): number {
  return brotliCompressSync(bytes, {
    params: {
      [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
      [zlibConstants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
    },
  }).length;
}

/** The version a crate is locked at in a `Cargo.lock`. */
export function lockedVersion(lockFilePath: string, crateName: string): string {
  const lockFile = readFileSync(lockFilePath, "utf8");
  return (
    lockFile.match(new RegExp(`name = "${crateName}"\\nversion = "([^"]+)"`))?.[1] ?? "not locked"
  );
}

/** The first line a tool prints for `--version`. */
export function toolVersion(command: string[], workingFolder: string): string {
  return runCommand(command, workingFolder).trim().split("\n")[0];
}

export function wasmOptVersion(workingFolder: string): string {
  const packageVersion = JSON.parse(
    readFileSync(join(toolsFolder, "binaryen", "node_modules", "binaryen", "package.json"), "utf8"),
  ).version;
  return `${toolVersion(["bun", wasmOptPath, "--version"], workingFolder)} (npm binaryen ${packageVersion}, run as \`bun node_modules/binaryen/bin/wasm-opt\`)`;
}
