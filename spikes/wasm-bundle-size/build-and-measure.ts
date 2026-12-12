// Builds the `import.wasm` stand-in (`import-module/`) with each setting of part 1 (builds A to
// E), runs wasm-bindgen and wasm-opt, and measures each file as it would be served: raw, gzip 9
// and brotli 11. Saves `import-module/pkg/build-sizes.json` and rewrites
// `results/import-module.md`.
//
// Run from anywhere: `bun spikes/wasm-bundle-size/build-and-measure.ts`. The tools are read from
// `~/prefetch/dbtablesketch/wasm-bundle-size/tools/` (see this folder's README).

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync, constants as zlibConstants } from "node:zlib";

import {
  type BuildSize,
  type BuildSizes,
  type TwiggyItem,
  buildSizesPath,
  crateFolder,
  packageFolder,
  writeImportModuleReport,
} from "./import-module-report.ts";

export const toolsFolder = join(
  homedir(),
  "prefetch",
  "dbtablesketch",
  "wasm-bundle-size",
  "tools",
);
const wasmBindgenPath = join(toolsFolder, "bin", "wasm-bindgen");
const twiggyPath = join(toolsFolder, "bin", "twiggy");
const wasmOptPath = join(toolsFolder, "binaryen", "node_modules", "binaryen", "bin", "wasm-opt");
const moduleFileName = "import_module_bg.wasm";
/**
 * The features rustc 1.100 enables for `wasm32-unknown-unknown` by default (`rustc --print cfg`);
 * wasm-bindgen drops the target features section, so wasm-opt is told them.
 */
const wasmFeatureFlags = [
  "--enable-bulk-memory",
  "--enable-bulk-memory-opt",
  "--enable-multivalue",
  "--enable-mutable-globals",
  "--enable-nontrapping-float-to-int",
  "--enable-reference-types",
  "--enable-sign-ext",
];
const glueFileName = "import_module.js";

interface BuildSetting {
  build: string;
  settings: string;
  isRecursionProtected: boolean;
  optimizationLevel: string;
  /** The `wasm-opt` level, or null to skip it. */
  wasmOptLevel: string | null;
  keepsNames?: boolean;
}

const smallestProfile = '`lto`, `codegen-units = 1`, `panic = "abort"`, `strip`';

export const buildSettings: BuildSetting[] = [
  {
    build: "A",
    settings: `sqlparser default features; \`opt-level = "z"\`, ${smallestProfile}; \`wasm-opt -Oz\``,
    isRecursionProtected: true,
    optimizationLevel: "z",
    wasmOptLevel: "-Oz",
  },
  {
    build: "B",
    settings: `sqlparser \`std\` only; \`opt-level = "z"\`, ${smallestProfile}; \`wasm-opt -Oz\``,
    isRecursionProtected: false,
    optimizationLevel: "z",
    wasmOptLevel: "-Oz",
  },
  {
    build: "C",
    settings: `sqlparser \`std\` only; \`opt-level = "s"\`, ${smallestProfile}; \`wasm-opt -Oz\``,
    isRecursionProtected: false,
    optimizationLevel: "s",
    wasmOptLevel: "-Oz",
  },
  {
    build: "D",
    settings: `sqlparser \`std\` only; \`opt-level = 3\`, ${smallestProfile}; \`wasm-opt -O3\``,
    isRecursionProtected: false,
    optimizationLevel: "3",
    wasmOptLevel: "-O3",
  },
  {
    build: "E",
    settings: `sqlparser \`std\` only; \`opt-level = "z"\`, ${smallestProfile}; no \`wasm-opt\``,
    isRecursionProtected: false,
    optimizationLevel: "z",
    wasmOptLevel: null,
  },
];

const namedBuildB: BuildSetting = {
  ...buildSettings[1],
  build: "B-names",
  wasmOptLevel: "-Oz",
  keepsNames: true,
};

function run(command: string[], environment: Record<string, string> = {}): string {
  const result = Bun.spawnSync(command, {
    cwd: crateFolder,
    env: { ...process.env, ...environment },
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(`${command.join(" ")} failed:\n${result.stderr.toString().slice(-4000)}`);
  }
  return result.stdout.toString();
}

function secondsSince(started: number): number {
  return (performance.now() - started) / 1000;
}

function gzipBytes(bytes: Uint8Array<ArrayBuffer>): number {
  return Bun.gzipSync(bytes, { level: 9 }).length;
}

function brotliBytes(bytes: Uint8Array<ArrayBuffer>): number {
  return brotliCompressSync(bytes, {
    params: {
      [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
      [zlibConstants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
    },
  }).length;
}

/** Builds one setting into `pkg/<build>` and returns its timings. */
function buildModule(setting: BuildSetting): {
  cargoSeconds: number;
  wasmOptSeconds: number | null;
} {
  const targetFolder = join(crateFolder, "target", `build-${setting.build}`);
  const outputFolder = join(packageFolder, setting.build);
  rmSync(targetFolder, { recursive: true, force: true });
  rmSync(outputFolder, { recursive: true, force: true });

  const cargoCommand = [
    "cargo",
    "build",
    "--release",
    "--lib",
    "--target",
    "wasm32-unknown-unknown",
    "--target-dir",
    targetFolder,
  ];
  if (!setting.isRecursionProtected) {
    cargoCommand.push("--no-default-features");
  }
  const cargoStarted = performance.now();
  run(cargoCommand, {
    CARGO_PROFILE_RELEASE_OPT_LEVEL: setting.optimizationLevel,
    CARGO_PROFILE_RELEASE_LTO: "true",
    CARGO_PROFILE_RELEASE_CODEGEN_UNITS: "1",
    CARGO_PROFILE_RELEASE_PANIC: "abort",
    CARGO_PROFILE_RELEASE_STRIP: setting.keepsNames ? "false" : "true",
  });
  const cargoSeconds = secondsSince(cargoStarted);

  const builtModule = join(targetFolder, "wasm32-unknown-unknown", "release", "import_module.wasm");
  run([wasmBindgenPath, "--target", "web", "--out-dir", outputFolder, builtModule]);

  if (setting.wasmOptLevel === null) {
    return { cargoSeconds, wasmOptSeconds: null };
  }
  const modulePath = join(outputFolder, moduleFileName);
  const wasmOptCommand = [
    "bun",
    wasmOptPath,
    setting.wasmOptLevel,
    ...wasmFeatureFlags,
    modulePath,
    "-o",
    modulePath,
  ];
  if (setting.keepsNames) {
    wasmOptCommand.push("--debuginfo");
  }
  const wasmOptStarted = performance.now();
  run(wasmOptCommand);
  return { cargoSeconds, wasmOptSeconds: secondsSince(wasmOptStarted) };
}

function measureBuild(setting: BuildSetting): BuildSize {
  console.log(`Building ${setting.build}: ${setting.settings}`);
  const { cargoSeconds, wasmOptSeconds } = buildModule(setting);
  const outputFolder = join(packageFolder, setting.build);
  const moduleBytes = readFileSync(join(outputFolder, moduleFileName));
  const glueBytes = readFileSync(join(outputFolder, glueFileName));
  const size: BuildSize = {
    build: setting.build,
    settings: setting.settings,
    rawBytes: moduleBytes.length,
    gzipBytes: gzipBytes(moduleBytes),
    brotliBytes: brotliBytes(moduleBytes),
    glueGzipBytes: gzipBytes(glueBytes),
    cargoSeconds,
    wasmOptSeconds,
  };
  console.log(
    `  raw ${size.rawBytes}, gzip ${size.gzipBytes}, brotli ${size.brotliBytes}, glue gzip ${size.glueGzipBytes}`,
  );
  return size;
}

interface TwiggyJsonItem {
  name: string;
  retained_size: number;
  retained_size_percent: number;
}

/** The 15 largest items of build B by retained size, or why they could not be listed. */
function twiggyTopRetained(): TwiggyItem[] | string {
  try {
    measureBuild(namedBuildB);
    const output = run([
      twiggyPath,
      "top",
      "--retained",
      "-n",
      "15",
      "-f",
      "json",
      join(packageFolder, namedBuildB.build, moduleFileName),
    ]);
    return (JSON.parse(output) as TwiggyJsonItem[]).map((item) => ({
      name: item.name,
      retainedBytes: item.retained_size,
      retainedPercent: item.retained_size_percent,
    }));
  } catch (error) {
    return `twiggy could not list build B: ${String(error).split("\n")[0]}`;
  }
}

function toolVersions(): Record<string, string> {
  const firstLine = (command: string[]) => run(command).trim().split("\n")[0];
  const lockFile = readFileSync(join(crateFolder, "Cargo.lock"), "utf8");
  const lockedVersion = (crateName: string) =>
    lockFile.match(new RegExp(`name = "${crateName}"\\nversion = "([^"]+)"`))?.[1] ?? "not locked";
  return {
    rustc: firstLine(["rustc", "--version"]),
    "Rust target": "wasm32-unknown-unknown",
    "wasm-bindgen (crate and CLI)": `${lockedVersion("wasm-bindgen")}, CLI ${firstLine([wasmBindgenPath, "--version"])}`,
    "wasm-opt": `${firstLine(["bun", wasmOptPath, "--version"])} (npm binaryen ${JSON.parse(readFileSync(join(toolsFolder, "binaryen", "node_modules", "binaryen", "package.json"), "utf8")).version}, run as \`bun node_modules/binaryen/bin/wasm-opt\`)`,
    twiggy: firstLine([twiggyPath, "--version"]),
    sqlparser: lockedVersion("sqlparser"),
    serde_json: lockedVersion("serde_json"),
    Bun: Bun.version,
  };
}

function main(): void {
  mkdirSync(packageFolder, { recursive: true });
  const builds = buildSettings.map(measureBuild);
  const sizes: BuildSizes = {
    measuredOn: new Date().toISOString().slice(0, 10),
    toolVersions: toolVersions(),
    builds,
    twiggyTopRetained: twiggyTopRetained(),
  };
  writeFileSync(buildSizesPath, `${JSON.stringify(sizes, null, 2)}\n`);
  writeImportModuleReport();
  console.log("Wrote results/import-module.md");
}

if (import.meta.main) {
  main();
}
