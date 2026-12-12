// Builds the `import.wasm` stand-in (`import-module/`) with each setting of part 1 (builds A to
// E), runs wasm-bindgen and wasm-opt, and measures each file as it would be served: raw, gzip 9
// and brotli 11. Saves `import-module/pkg/build-sizes.json` and rewrites
// `results/import-module.md`.
//
// Run from anywhere: `bun spikes/wasm-bundle-size/build-and-measure.ts`. The tools are read from
// `~/prefetch/dbtablesketch/wasm-bundle-size/tools/` (see this folder's README).

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  type BuildSize,
  type BuildSizes,
  type TwiggyItem,
  buildSizesPath,
  crateFolder,
  packageFolder,
  writeImportModuleReport,
} from "./import-module-report.ts";
import {
  brotliBytes,
  gzipBytes,
  lockedVersion,
  runCommand,
  secondsSince,
  smallestProfileEnvironment,
  toolVersion,
  twiggyPath,
  wasmBindgenPath,
  wasmFeatureFlags,
  wasmOptPath,
  wasmOptVersion,
} from "./measure-tools.ts";

const moduleFileName = "import_module_bg.wasm";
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
  return runCommand(command, crateFolder, environment);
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
  run(cargoCommand, smallestProfileEnvironment(setting.optimizationLevel, setting.keepsNames));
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
  const lockFilePath = join(crateFolder, "Cargo.lock");
  return {
    rustc: toolVersion(["rustc", "--version"], crateFolder),
    "Rust target": "wasm32-unknown-unknown",
    "wasm-bindgen (crate and CLI)": `${lockedVersion(lockFilePath, "wasm-bindgen")}, CLI ${toolVersion([wasmBindgenPath, "--version"], crateFolder)}`,
    "wasm-opt": wasmOptVersion(crateFolder),
    twiggy: toolVersion([twiggyPath, "--version"], crateFolder),
    sqlparser: lockedVersion(lockFilePath, "sqlparser"),
    serde_json: lockedVersion(lockFilePath, "serde_json"),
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
