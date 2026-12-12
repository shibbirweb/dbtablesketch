// Part 3: does any `wasm-opt` setting give a smaller gzip file than no `wasm-opt` at all?
// Builds the import module with build E's settings (sqlparser `std` only, build B's profile)
// and the core module's step 3 (`steps-export`) once each, runs wasm-bindgen, then runs
// `wasm-opt` with each flag set on a copy of the wasm-bindgen output and measures raw, gzip 9
// and brotli 11. Writes `results/wasm-opt-flags.md`.
//
// Run from the repository root: `bun spikes/wasm-bundle-size/try-wasm-opt-flags.ts`, then
// `cargo clean` in `import-module/` and `core-module/`.

import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  brotliBytes,
  gzipBytes,
  runCommand,
  secondsSince,
  smallestProfileEnvironment,
  wasmBindgenPath,
  wasmFeatureFlags,
  wasmOptPath,
  wasmOptVersion,
} from "./measure-tools.ts";

const spikeFolder = import.meta.dir;
const reportPath = join(spikeFolder, "results", "wasm-opt-flags.md");

interface StandInModule {
  name: string;
  crateFolder: string;
  cargoArguments: string[];
  builtFileName: string;
  moduleFileName: string;
}

const standInModules: StandInModule[] = [
  {
    name: "import.wasm stand-in (build E's settings)",
    crateFolder: join(spikeFolder, "import-module"),
    cargoArguments: ["--no-default-features"],
    builtFileName: "import_module.wasm",
    moduleFileName: "import_module_bg.wasm",
  },
  {
    name: "core.wasm stand-in, step 3",
    crateFolder: join(spikeFolder, "core-module"),
    cargoArguments: ["--features", "steps-export"],
    builtFileName: "core_module.wasm",
    moduleFileName: "core_module_bg.wasm",
  },
];

/** `null` is the wasm-bindgen output as it is (build E). */
const wasmOptFlagSets: (string[] | null)[] = [
  null,
  ["-Oz"],
  ["-Oz", "--converge"],
  ["-Os"],
  ["-O2"],
  ["-O1"],
];

interface FlagSetSize {
  moduleName: string;
  flags: string;
  rawBytes: number;
  gzipBytes: number;
  brotliBytes: number;
  wasmOptSeconds: number | null;
}

function buildWithWasmBindgen(standInModule: StandInModule): string {
  const targetFolder = join(standInModule.crateFolder, "target", "wasm-opt-flags");
  const outputFolder = join(standInModule.crateFolder, "pkg", "wasm-opt-flags");
  rmSync(outputFolder, { recursive: true, force: true });
  runCommand(
    [
      "cargo",
      "build",
      "--release",
      "--lib",
      "--target",
      "wasm32-unknown-unknown",
      "--target-dir",
      targetFolder,
      ...standInModule.cargoArguments,
    ],
    standInModule.crateFolder,
    smallestProfileEnvironment("z"),
  );
  const builtModule = join(targetFolder, "wasm32-unknown-unknown", "release", standInModule.builtFileName);
  runCommand([wasmBindgenPath, "--target", "web", "--out-dir", outputFolder, builtModule], standInModule.crateFolder);
  return join(outputFolder, standInModule.moduleFileName);
}

function measureFlagSet(standInModule: StandInModule, bindgenModulePath: string, flags: string[] | null): FlagSetSize {
  const flagsName = flags === null ? "no wasm-opt" : flags.join(" ");
  const triedModulePath = join(
    standInModule.crateFolder,
    "pkg",
    "wasm-opt-flags",
    `${flagsName.replaceAll(/[^\w]+/g, "-")}.wasm`,
  );
  copyFileSync(bindgenModulePath, triedModulePath);
  let wasmOptSeconds: number | null = null;
  if (flags !== null) {
    const wasmOptStarted = performance.now();
    runCommand(
      ["bun", wasmOptPath, ...flags, ...wasmFeatureFlags, triedModulePath, "-o", triedModulePath],
      standInModule.crateFolder,
    );
    wasmOptSeconds = secondsSince(wasmOptStarted);
  }
  const moduleBytes = new Uint8Array(readFileSync(triedModulePath));
  return {
    moduleName: standInModule.name,
    flags: flagsName,
    rawBytes: moduleBytes.length,
    gzipBytes: gzipBytes(moduleBytes),
    brotliBytes: brotliBytes(moduleBytes),
    wasmOptSeconds,
  };
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

function writeReport(sizes: FlagSetSize[], measuredOn: string, wasmOptVersionText: string): void {
  const lines = [
    "# wasm-opt flags against no wasm-opt (part 3)",
    "",
    `Written by \`try-wasm-opt-flags.ts\` on ${measuredOn}, wasm-opt ${wasmOptVersionText}. Each stand-in is built once with build B's profile (\`opt-level = "z"\`, \`lto\`, \`codegen-units = 1\`, \`panic = "abort"\`, \`strip\`) and run through wasm-bindgen; each row runs \`wasm-opt\` with its flags (and the target feature flags) on a copy of that output. Gzip is level 9, brotli quality 11. Against no wasm-opt: positive is larger.`,
    "",
    "| Module | wasm-opt flags | Raw | Gzip | Brotli | Gzip against no wasm-opt | Raw against no wasm-opt | wasm-opt s |",
    "|---|---|---:|---:|---:|---:|---:|---:|",
  ];
  for (const size of sizes) {
    const baseline = sizes.find((candidate) => candidate.moduleName === size.moduleName && candidate.flags === "no wasm-opt");
    const gzipDifference = baseline === undefined ? 0 : size.gzipBytes - baseline.gzipBytes;
    const rawDifference = baseline === undefined ? 0 : size.rawBytes - baseline.rawBytes;
    lines.push(
      `| ${size.moduleName} | ${size.flags === "no wasm-opt" ? "no wasm-opt" : `\`${size.flags}\``} | ${formatNumber(size.rawBytes)} | ${formatNumber(size.gzipBytes)} | ${formatNumber(size.brotliBytes)} | ${gzipDifference > 0 ? "+" : ""}${formatNumber(gzipDifference)} | ${rawDifference > 0 ? "+" : ""}${formatNumber(rawDifference)} | ${size.wasmOptSeconds === null ? "none" : size.wasmOptSeconds.toFixed(1)} |`,
    );
  }
  lines.push("");
  writeFileSync(reportPath, lines.join("\n"));
}

function main(): void {
  const sizes: FlagSetSize[] = [];
  for (const standInModule of standInModules) {
    mkdirSync(join(standInModule.crateFolder, "pkg"), { recursive: true });
    const bindgenModulePath = buildWithWasmBindgen(standInModule);
    for (const flags of wasmOptFlagSets) {
      const size = measureFlagSet(standInModule, bindgenModulePath, flags);
      console.log(`${size.moduleName}, ${size.flags}: raw ${size.rawBytes}, gzip ${size.gzipBytes}, brotli ${size.brotliBytes}`);
      sizes.push(size);
    }
  }
  writeReport(sizes, new Date().toISOString().slice(0, 10), wasmOptVersion(spikeFolder));
  console.log(`Wrote ${reportPath}`);
}

main();
