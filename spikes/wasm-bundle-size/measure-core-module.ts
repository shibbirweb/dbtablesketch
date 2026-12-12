// Builds the `core.wasm` stand-in (`core-module/`) step by step (0 empty, 1 model and envelope,
// 2 search, 3 PostgreSQL export) with build B's Cargo profile, runs wasm-bindgen and
// `wasm-opt -Oz`, and measures each step as served, with and without wasm-opt. Loads every step
// in Bun and checks it against the fixtures and the TypeScript core (round trip, search, export),
// then reads step 3 with twiggy. Saves `core-module/pkg/core-sizes.json` and rewrites
// `results/core-module.md`.
//
// Run from anywhere: `bun spikes/wasm-bundle-size/measure-core-module.ts`.

import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Diagram } from "../../packages/core-protocol/src/model.ts";
import { sqlExporter } from "../../apps/web/src/lib/core/ts-core/export/sql/sql-exporter.ts";
import { searchDocument } from "../../apps/web/src/lib/core/ts-core/search.ts";
import {
  type CoreCheck,
  type CoreSizes,
  type CoreStepSize,
  type CoreTwiggyItem,
  type CrateShare,
  type ServedSize,
  coreCrateFolder,
  corePackageFolder,
  coreSizesPath,
  writeCoreModuleReport,
} from "./core-module-report.ts";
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

const moduleFileName = "core_module_bg.wasm";
const moduleWithoutWasmOptFileName = "core_module_bg.no-wasm-opt.wasm";
const glueFileName = "core_module.js";
const fixturesFolder = join(
  import.meta.dir,
  "..",
  "..",
  "packages",
  "file-format",
  "fixtures",
  "valid",
);
const fixtureNames = ["every-field.dbts.json", "blog.dbts.json"];

interface CoreStep {
  step: number;
  adds: string;
  /** Cargo features, empty for step 0. */
  features: string;
}

const coreSteps: CoreStep[] = [
  { step: 0, adds: "empty: `handle_message` returns its input", features: "" },
  {
    step: 1,
    adds: "model and envelope: `open`, `serialize`, `stats`",
    features: "steps-open",
  },
  { step: 2, adds: "search", features: "steps-search" },
  { step: 3, adds: "PostgreSQL export", features: "steps-export" },
];

function run(command: string[], environment: Record<string, string> = {}): string {
  return runCommand(command, coreCrateFolder, environment);
}

function servedSize(path: string): ServedSize {
  const moduleBytes = readFileSync(path);
  return {
    rawBytes: moduleBytes.length,
    gzipBytes: gzipBytes(moduleBytes),
    brotliBytes: brotliBytes(moduleBytes),
  };
}

function stepFolder(step: number, keepsNames = false): string {
  return join(corePackageFolder, keepsNames ? `step-${step}-names` : `step-${step}`);
}

/** Builds one step into `pkg/step-N`: the wasm-bindgen output kept aside, then `wasm-opt -Oz`. */
function buildStep(coreStep: CoreStep, keepsNames = false): { cargoSeconds: number } {
  const targetFolder = join(coreCrateFolder, "target", keepsNames ? "steps-names" : "steps");
  const outputFolder = stepFolder(coreStep.step, keepsNames);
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
  if (coreStep.features) {
    cargoCommand.push("--features", coreStep.features);
  }
  const cargoStarted = performance.now();
  run(cargoCommand, smallestProfileEnvironment("z", keepsNames));
  const cargoSeconds = secondsSince(cargoStarted);
  const builtModule = join(targetFolder, "wasm32-unknown-unknown", "release", "core_module.wasm");
  run([wasmBindgenPath, "--target", "web", "--out-dir", outputFolder, builtModule]);
  const modulePath = join(outputFolder, moduleFileName);
  copyFileSync(modulePath, join(outputFolder, moduleWithoutWasmOptFileName));
  const wasmOptCommand = [
    "bun",
    wasmOptPath,
    "-Oz",
    ...wasmFeatureFlags,
    modulePath,
    "-o",
    modulePath,
  ];
  if (keepsNames) {
    wasmOptCommand.push("--debuginfo");
  }
  run(wasmOptCommand);
  return { cargoSeconds };
}

function measureStep(coreStep: CoreStep): CoreStepSize {
  console.log(`Building step ${coreStep.step}: ${coreStep.adds}`);
  const { cargoSeconds } = buildStep(coreStep);
  const outputFolder = stepFolder(coreStep.step);
  const size: CoreStepSize = {
    step: coreStep.step,
    adds: coreStep.adds,
    features: coreStep.features ? `\`${coreStep.features}\`` : "none",
    withWasmOpt: servedSize(join(outputFolder, moduleFileName)),
    withoutWasmOpt: servedSize(join(outputFolder, moduleWithoutWasmOptFileName)),
    glueGzipBytes: gzipBytes(readFileSync(join(outputFolder, glueFileName))),
    cargoSeconds,
  };
  console.log(
    `  wasm-opt gzip ${size.withWasmOpt.gzipBytes} brotli ${size.withWasmOpt.brotliBytes}; no wasm-opt gzip ${size.withoutWasmOpt.gzipBytes} brotli ${size.withoutWasmOpt.brotliBytes}`,
  );
  return size;
}

interface CoreModule {
  initSync: (options: { module: Uint8Array }) => unknown;
  handle_message: (messageJson: string) => string;
}

async function loadStep(step: number): Promise<CoreModule> {
  const outputFolder = stepFolder(step);
  const coreModule = (await import(join(outputFolder, glueFileName))) as CoreModule;
  coreModule.initSync({ module: readFileSync(join(outputFolder, moduleFileName)) });
  return coreModule;
}

interface ResponseMessage {
  v: number;
  id: number;
  ok: boolean;
  revision?: number;
  result?: Record<string, unknown>;
  error?: { code: string; message: string };
}

let nextRequestId = 1;

function send(coreModule: CoreModule, type: string, payload: unknown): ResponseMessage {
  const request = { v: 1, id: nextRequestId++, type, payload };
  return JSON.parse(coreModule.handle_message(JSON.stringify(request))) as ResponseMessage;
}

function resultOf(response: ResponseMessage): Record<string, unknown> {
  if (!response.ok || !response.result) {
    throw new Error(`${response.error?.code}: ${response.error?.message}`);
  }
  return response.result;
}

/** The first line where two texts differ, for a check's detail. */
function firstDifference(expected: string, actual: string): string {
  const expectedLines = expected.split("\n");
  const actualLines = actual.split("\n");
  for (let line = 0; line < Math.max(expectedLines.length, actualLines.length); line++) {
    if (expectedLines[line] !== actualLines[line]) {
      return `line ${line + 1}: TypeScript \`${expectedLines[line] ?? "(none)"}\`, WASM \`${actualLines[line] ?? "(none)"}\``;
    }
  }
  return "equal";
}

const searchQueries: { query: string; match: "fuzzy" | "contains" | "qualified" }[] = [
  { query: "cust", match: "fuzzy" },
  { query: "id", match: "fuzzy" },
  { query: "orders.", match: "fuzzy" },
  { query: "post.tit", match: "fuzzy" },
  { query: "ord", match: "contains" },
  { query: "e", match: "fuzzy" },
  { query: "s.i", match: "qualified" },
];

const exportOptionSets: { label: string; options: Record<string, boolean> }[] = [
  { label: "default options", options: {} },
  {
    label: "records, drops, transaction, no comments",
    options: {
      include_records: true,
      include_drop_statements: true,
      include_comments: false,
      wrap_in_transaction: true,
    },
  },
];

async function checkStep(step: number): Promise<CoreCheck[]> {
  const coreModule = await loadStep(step);
  const checks: CoreCheck[] = [];
  if (step === 0) {
    const message = JSON.stringify({ v: 1, id: 1, type: "hello", payload: {} });
    const answer = coreModule.handle_message(message);
    checks.push({
      check: "step 0: echo",
      isPassing: answer === message,
      detail: "`handle_message` returns its input",
    });
    return checks;
  }
  for (const fixtureName of fixtureNames) {
    const text = readFileSync(join(fixturesFolder, fixtureName), "utf8");
    const document = JSON.parse(text) as Diagram;
    try {
      const opened = resultOf(send(coreModule, "open", { bytes: text }));
      const stats = resultOf(send(coreModule, "stats", {}));
      const expectedColumns = document.schema.tables.reduce(
        (count, table) => count + table.columns.length,
        0,
      );
      const isStatsEqual =
        stats.tables === document.schema.tables.length &&
        stats.columns === expectedColumns &&
        stats.relationships === document.schema.relationships.length;
      const serialized = resultOf(send(coreModule, "serialize", {})).bytes as string;
      const isRoundTripEqual = Bun.deepEquals(JSON.parse(serialized), document, true);
      checks.push({
        check: `step ${step}: open, stats and round trip of \`${fixtureName}\``,
        isPassing: opened.document_id === document.id && isStatsEqual && isRoundTripEqual,
        detail: `stats ${stats.tables} tables, ${stats.columns} columns, ${stats.relationships} relationships, ${stats.wasm_memory_bytes} bytes of WASM memory; serialized JSON ${isRoundTripEqual ? "equals" : "differs from"} the input as values`,
      });
      if (step >= 2) {
        const differing: string[] = [];
        let matchCount = 0;
        for (const { query, match } of searchQueries) {
          const actual = resultOf(send(coreModule, "search", { query, limit: 50, match })).matches;
          const expected = searchDocument(document, query, 50, match);
          matchCount += expected.length;
          if (!Bun.deepEquals(actual, expected, true)) {
            differing.push(`${match} \`${query}\``);
          }
        }
        checks.push({
          check: `step ${step}: search on \`${fixtureName}\` equals the TypeScript core`,
          isPassing: differing.length === 0,
          detail:
            differing.length === 0
              ? `${searchQueries.length} queries, ${matchCount} matches, all equal`
              : `differs on ${differing.join(", ")}`,
        });
      }
      if (step >= 3) {
        for (const { label, options } of exportOptionSets) {
          const actual = resultOf(
            send(coreModule, "export", { format: "sql", scope: "all", options }),
          );
          const expected = sqlExporter.write({ document, options });
          const isEqual =
            actual.bytes === expected.text &&
            actual.filename === expected.filename &&
            actual.mime === expected.mime;
          checks.push({
            check: `step ${step}: PostgreSQL export of \`${fixtureName}\`, ${label}, equals the TypeScript exporter`,
            isPassing: isEqual,
            detail: isEqual
              ? `${(actual.bytes as string).length} characters, \`${actual.filename}\``
              : firstDifference(expected.text, actual.bytes as string),
          });
        }
      }
    } catch (error) {
      checks.push({
        check: `step ${step}: \`${fixtureName}\``,
        isPassing: false,
        detail: String(error),
      });
    }
  }
  return checks;
}

interface TwiggyJsonItem {
  name: string;
  shallow_size?: number;
  shallow_size_percent?: number;
  retained_size?: number;
  retained_size_percent?: number;
}

/** Crate paths in twiggy's names, with or without rustc's `[hash]` after the crate name. */
const cratePathPattern =
  /\b(serde_json|serde_core|serde|zmij|itoa|ryu|core_module|wasm_bindgen|std|core|alloc|dlmalloc|hashbrown|__rustc)(\[[0-9a-f]+\])?::/g;
/** Methods of primitive types (`<str>::to_lowercase`), which come from `core` and `alloc`. */
const primitiveMethodPattern = /^<(str|char|\[[^\]]*\]|u\d+|i\d+|f\d+|usize|isize|bool)>::/;
const serdeCrates = new Set(["serde_json", "serde_core", "serde", "zmij", "itoa", "ryu"]);
const standardCrates = new Set(["std", "core", "alloc", "dlmalloc", "hashbrown", "__rustc"]);
export const notServedShare = "debug names (not served)";

/**
 * Where an item's bytes belong. Generic code names several crates, so serde comes first: an
 * item that names serde, serde_json or their number formatting crates (zmij, itoa, ryu) is
 * serialization code, split by whether it is instantiated for one of our types (derived impls)
 * or not (the parser, writer and `Value`). The name subsections only exist in the build with
 * names and are not served.
 */
function crateOf(itemName: string): string {
  if (itemName.endsWith("subsection")) {
    return notServedShare;
  }
  if (itemName.startsWith("data segment")) {
    return "data segments (strings, tables)";
  }
  const crates = new Set([...itemName.matchAll(cratePathPattern)].map((match) => match[1]));
  if ([...crates].some((crateName) => serdeCrates.has(crateName))) {
    return crates.has("core_module")
      ? "serde and serde_json, instantiated for our types (derived impls)"
      : "serde and serde_json (parser, writer, `Value`, number formatting)";
  }
  if (crates.has("core_module")) {
    return "core_module (our code, with what it inlines)";
  }
  if (crates.has("wasm_bindgen")) {
    return "wasm_bindgen";
  }
  if (
    [...crates].some((crateName) => standardCrates.has(crateName)) ||
    primitiveMethodPattern.test(itemName)
  ) {
    return "std, core and alloc";
  }
  return "other (glue shims, tables, unnamed code)";
}

/** A twiggy name without rustc's crate hashes, so it fits a table cell. */
function withoutCrateHashes(itemName: string): string {
  return itemName.replaceAll(/\[[0-9a-f]{8,}\]/g, "");
}

/** Step 3 rebuilt with names: the top 15 by retained size and the shallow bytes by crate. */
function readStepThreeWithTwiggy(): {
  twiggyTopRetained: CoreTwiggyItem[] | string;
  crateShares: CrateShare[] | string;
} {
  try {
    const stepThree = coreSteps[3];
    console.log("Building step 3 with names for twiggy");
    buildStep(stepThree, true);
    const modulePath = join(stepFolder(stepThree.step, true), moduleFileName);
    const topRetained = (
      JSON.parse(
        run([twiggyPath, "top", "--retained", "-n", "30", "-f", "json", modulePath]),
      ) as TwiggyJsonItem[]
    )
      .filter((item) => crateOf(item.name) !== notServedShare)
      .slice(0, 15);
    const everyItem = JSON.parse(
      run([twiggyPath, "top", "-n", "1000000", "-f", "json", modulePath]),
    ) as TwiggyJsonItem[];
    const totals = new Map<string, number>();
    let servedBytes = 0;
    for (const item of everyItem) {
      const shallowBytes = item.shallow_size ?? 0;
      const crateName = crateOf(item.name);
      if (crateName !== notServedShare) {
        servedBytes += shallowBytes;
      }
      totals.set(crateName, (totals.get(crateName) ?? 0) + shallowBytes);
    }
    return {
      twiggyTopRetained: topRetained.map((item) => ({
        name: withoutCrateHashes(item.name),
        retainedBytes: item.retained_size ?? 0,
        retainedPercent: item.retained_size_percent ?? 0,
      })),
      crateShares: [...totals.entries()]
        .map(([crateName, shallowBytes]) => ({
          crateName,
          shallowBytes,
          shallowPercent: crateName === notServedShare ? 0 : (shallowBytes / servedBytes) * 100,
        }))
        .sort((first, second) => second.shallowBytes - first.shallowBytes),
    };
  } catch (error) {
    const reason = `twiggy could not read step 3: ${String(error).split("\n")[0]}`;
    return { twiggyTopRetained: reason, crateShares: reason };
  }
}

function toolVersions(): Record<string, string> {
  const lockFilePath = join(coreCrateFolder, "Cargo.lock");
  return {
    rustc: toolVersion(["rustc", "--version"], coreCrateFolder),
    "Rust target": "wasm32-unknown-unknown",
    "wasm-bindgen (crate and CLI)": `${lockedVersion(lockFilePath, "wasm-bindgen")}, CLI ${toolVersion([wasmBindgenPath, "--version"], coreCrateFolder)}`,
    "wasm-opt": wasmOptVersion(coreCrateFolder),
    twiggy: toolVersion([twiggyPath, "--version"], coreCrateFolder),
    serde: lockedVersion(lockFilePath, "serde"),
    serde_json: lockedVersion(lockFilePath, "serde_json"),
    Bun: Bun.version,
  };
}

async function main(): Promise<void> {
  mkdirSync(corePackageFolder, { recursive: true });
  const steps = coreSteps.map(measureStep);
  const checks: CoreCheck[] = [];
  for (const coreStep of coreSteps) {
    checks.push(...(await checkStep(coreStep.step)));
  }
  for (const check of checks) {
    console.log(`${check.isPassing ? "pass" : "FAIL"}: ${check.check} (${check.detail})`);
  }
  const { twiggyTopRetained, crateShares } = readStepThreeWithTwiggy();
  const sizes: CoreSizes = {
    measuredOn: new Date().toISOString().slice(0, 10),
    toolVersions: toolVersions(),
    steps,
    checks,
    twiggyTopRetained,
    crateShares,
  };
  writeFileSync(coreSizesPath, `${JSON.stringify(sizes, null, 2)}\n`);
  writeCoreModuleReport();
  console.log("Wrote results/core-module.md");
}

if (import.meta.main) {
  await main();
}
