// Writes `results/core-module.md` from what `measure-core-module.ts` (the WASM steps) and
// `measure-typescript-core.ts` (the TypeScript bundles) saved in `core-module/pkg/`, with the
// estimate of the whole `core.wasm` and the sum with part 1's `import.wasm`. Both scripts call it,
// so the file is rewritten on every run with every number the last runs measured.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const spikeFolder = import.meta.dir;
export const coreCrateFolder = join(spikeFolder, "core-module");
export const corePackageFolder = join(coreCrateFolder, "pkg");
export const coreSizesPath = join(corePackageFolder, "core-sizes.json");
export const typescriptSizesPath = join(corePackageFolder, "typescript-sizes.json");
const reportPath = join(spikeFolder, "results", "core-module.md");
const importReportPath = join(spikeFolder, "results", "import-module.md");

/** D11's target for all WebAssembly, compressed: about 2 MB, taken as 2,000,000 bytes. */
const targetBytes = 2_000_000;

export interface ServedSize {
  rawBytes: number;
  gzipBytes: number;
  brotliBytes: number;
}

export interface CoreStepSize {
  step: number;
  adds: string;
  features: string;
  /** After `wasm-opt -Oz` (build B's settings). */
  withWasmOpt: ServedSize;
  /** Straight from wasm-bindgen (build E's settings). */
  withoutWasmOpt: ServedSize;
  glueGzipBytes: number;
  cargoSeconds: number;
}

export interface CrateShare {
  crateName: string;
  shallowBytes: number;
  shallowPercent: number;
}

export interface CoreTwiggyItem {
  name: string;
  retainedBytes: number;
  retainedPercent: number;
}

export interface CoreCheck {
  check: string;
  isPassing: boolean;
  detail: string;
}

export interface CoreSizes {
  measuredOn: string;
  toolVersions: Record<string, string>;
  steps: CoreStepSize[];
  checks: CoreCheck[];
  twiggyTopRetained: CoreTwiggyItem[] | string;
  crateShares: CrateShare[] | string;
}

export interface TypescriptBundleSize {
  bundle: string;
  /** The step the bundle stands for, or null for the whole core. */
  step: number | null;
  files: string;
  minifiedBytes: number;
  gzipBytes: number;
  /** Bytes of the minified output that come from each input folder (Bun's metafile). */
  note: string;
}

export interface TypescriptSizes {
  measuredOn: string;
  bunVersion: string;
  bundles: TypescriptBundleSize[];
}

/** Names of the TypeScript bundles the estimate reads (`measure-typescript-core.ts`). */
export const typescriptBundleNames = {
  stepOne: "step 1: open, stats, serialize (file-format read and write)",
  stepOneAsWired: "step 1 as the core wires it (core-state.ts and session-requests.ts)",
  stepTwo: "step 2: step 1 and search",
  stepThree: "step 3: step 2 and PostgreSQL export",
  wholeWithoutImport: "whole TypeScript core without import/",
  wholeWithImport: "whole TypeScript core with import/",
} as const;

function readJson<Shape>(path: string): Shape | null {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Shape) : null;
}

function bytes(count: number): string {
  return Math.round(count).toLocaleString("en-US");
}

function ratioText(ratio: number): string {
  return ratio.toFixed(3);
}

function wasmStepsSection(sizes: CoreSizes): string[] {
  const lines = [
    "## WASM steps",
    "",
    `Measured ${sizes.measuredOn}. Bytes of \`core_module_bg.wasm\` as served: raw, gzip level 9, brotli quality 11. Every step is built with build B's Cargo profile (\`opt-level = "z"\`, \`lto = true\`, \`codegen-units = 1\`, \`panic = "abort"\`, \`strip = true\`), then wasm-bindgen \`--target web\`; "wasm-opt" adds \`wasm-opt -Oz\` with rustc's feature flags (build B), "no wasm-opt" is the wasm-bindgen output (build E). Glue is \`core_module.js\` gzip 9. Added is the gzip over the step before.`,
    "",
    "| Step | Adds | Features | wasm-opt raw | wasm-opt gzip | wasm-opt brotli | no wasm-opt raw | no wasm-opt gzip | no wasm-opt brotli | Added gzip (wasm-opt) | Added gzip (no wasm-opt) | Glue gzip | Cargo s |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ];
  sizes.steps.forEach((step, position) => {
    const previous = position > 0 ? sizes.steps[position - 1] : null;
    const addedWithWasmOpt = previous
      ? bytes(step.withWasmOpt.gzipBytes - previous.withWasmOpt.gzipBytes)
      : "";
    const addedWithoutWasmOpt = previous
      ? bytes(step.withoutWasmOpt.gzipBytes - previous.withoutWasmOpt.gzipBytes)
      : "";
    lines.push(
      `| ${step.step} | ${step.adds} | ${step.features} | ${bytes(step.withWasmOpt.rawBytes)} | ${bytes(step.withWasmOpt.gzipBytes)} | ${bytes(step.withWasmOpt.brotliBytes)} | ${bytes(step.withoutWasmOpt.rawBytes)} | ${bytes(step.withoutWasmOpt.gzipBytes)} | ${bytes(step.withoutWasmOpt.brotliBytes)} | ${addedWithWasmOpt} | ${addedWithoutWasmOpt} | ${bytes(step.glueGzipBytes)} | ${step.cargoSeconds.toFixed(1)} |`,
    );
  });
  lines.push("", "Tools:", "");
  for (const [tool, version] of Object.entries(sizes.toolVersions)) {
    lines.push(`- ${tool}: ${version}`);
  }
  return lines;
}

function checksSection(sizes: CoreSizes): string[] {
  const lines = [
    "## Checks",
    "",
    "Each step's `wasm-opt` build loaded in Bun with `initSync` and driven through `handle_message`.",
    "",
    "| Check | Result | Detail |",
    "|---|---|---|",
  ];
  for (const check of sizes.checks) {
    lines.push(
      `| ${check.check} | ${check.isPassing ? "pass" : "FAIL"} | ${check.detail.replaceAll("|", "\\|").replaceAll("\n", " ")} |`,
    );
  }
  return lines;
}

function twiggySection(sizes: CoreSizes): string[] {
  const lines = [
    "## Where the bytes go (step 3)",
    "",
    "Step 3 rebuilt with names (`strip = false`, `wasm-opt -Oz --debuginfo`), read with twiggy.",
    "",
  ];
  if (typeof sizes.crateShares === "string") {
    lines.push(sizes.crateShares);
  } else {
    lines.push(
      "Shallow bytes by owner, each item counted once (`crateOf` in `measure-core-module.ts`): an item whose name mentions serde, serde_json or their number formatting crates (zmij, itoa, ryu) is serialization code, split by whether it is instantiated for one of our types; then our crate, wasm_bindgen, the standard library and data segments. Percent is of the served bytes (the debug names exist only in this build):",
      "",
      "| Crate | Shallow bytes | Percent |",
      "|---|---:|---:|",
    );
    for (const share of sizes.crateShares) {
      lines.push(
        `| ${share.crateName} | ${bytes(share.shallowBytes)} | ${share.shallowPercent === 0 ? "not served" : share.shallowPercent.toFixed(2)} |`,
      );
    }
  }
  lines.push("", "Top 15 by retained size (retained sizes overlap):", "");
  if (typeof sizes.twiggyTopRetained === "string") {
    lines.push(sizes.twiggyTopRetained);
  } else {
    lines.push("| Item | Retained bytes | Percent |", "|---|---:|---:|");
    for (const item of sizes.twiggyTopRetained) {
      lines.push(
        `| \`${item.name.replaceAll("|", "\\|").slice(0, 240)}\` | ${bytes(item.retainedBytes)} | ${item.retainedPercent.toFixed(2)} |`,
      );
    }
  }
  return lines;
}

function typescriptSection(typescriptSizes: TypescriptSizes): string[] {
  const lines = [
    "## TypeScript bundles",
    "",
    `Measured ${typescriptSizes.measuredOn} with \`Bun.build\` (\`minify: true\`, \`target: "browser"\`, one ES module), Bun ${typescriptSizes.bunVersion}; gzip level 9 of the minified output.`,
    "",
    "| Bundle | Step | Files | Minified | Gzip | Note |",
    "|---|---:|---|---:|---:|---|",
  ];
  for (const bundle of typescriptSizes.bundles) {
    lines.push(
      `| ${bundle.bundle} | ${bundle.step ?? ""} | ${bundle.files} | ${bytes(bundle.minifiedBytes)} | ${bytes(bundle.gzipBytes)} | ${bundle.note} |`,
    );
  }
  return lines;
}

/** Part 1's sizes of `import.wasm`, read from its committed results (builds B and E). */
function importModuleSizes(): Record<"B" | "E", { gzipBytes: number; brotliBytes: number }> | null {
  if (!existsSync(importReportPath)) {
    return null;
  }
  const report = readFileSync(importReportPath, "utf8");
  const rowOf = (build: string) => {
    const row = report.split("\n").find((line) => line.startsWith(`| ${build} |`));
    if (!row) {
      return null;
    }
    const cells = row.split("|").map((cell) => cell.trim());
    // | build | settings | raw | gzip | brotli | ...
    return { gzipBytes: Number(cells[4]), brotliBytes: Number(cells[5]) };
  };
  const buildB = rowOf("B");
  const buildE = rowOf("E");
  return buildB && buildE ? { B: buildB, E: buildE } : null;
}

function estimateSection(sizes: CoreSizes, typescriptSizes: TypescriptSizes): string[] {
  const bundle = (name: string) => {
    const found = typescriptSizes.bundles.find((candidate) => candidate.bundle === name);
    if (!found) {
      throw new Error(`no TypeScript bundle named ${name}`);
    }
    return found;
  };
  const stepSize = (step: number) => {
    const found = sizes.steps.find((candidate) => candidate.step === step);
    if (!found) {
      throw new Error(`no WASM step ${step}`);
    }
    return found;
  };
  const typescriptStepOne = bundle(typescriptBundleNames.stepOne).gzipBytes;
  const typescriptStepTwo = bundle(typescriptBundleNames.stepTwo).gzipBytes;
  const typescriptStepThree = bundle(typescriptBundleNames.stepThree).gzipBytes;
  const typescriptWhole = bundle(typescriptBundleNames.wholeWithoutImport).gzipBytes;
  const typescriptSearchAdded = typescriptStepTwo - typescriptStepOne;
  const typescriptExportAdded = typescriptStepThree - typescriptStepTwo;
  const typescriptRest = typescriptWhole - typescriptStepOne;
  const importSizes = importModuleSizes();

  const lines = [
    "## Estimate of the whole core.wasm",
    "",
    "For each feature step, the WASM bytes it added divided by the gzip bytes its TypeScript counterpart added gives a ratio. The whole `core.wasm` is then estimated as WASM step 1 plus the rest of the TypeScript core (the whole core without `import/`, minus TypeScript step 1) times the ratio; the low estimate takes the smaller of the two ratios, the high one the larger.",
    "",
    `TypeScript (gzip): step 1 ${bytes(typescriptStepOne)}, step 2 ${bytes(typescriptStepTwo)} (search adds ${bytes(typescriptSearchAdded)}), step 3 ${bytes(typescriptStepThree)} (export adds ${bytes(typescriptExportAdded)}), whole core without \`import/\` ${bytes(typescriptWhole)}, so the rest is ${bytes(typescriptWhole)} - ${bytes(typescriptStepOne)} = ${bytes(typescriptRest)}.`,
    "",
    "| WASM build | Served as | Step 1 | Search adds | Ratio | Export adds | Ratio | Low: step 1 + rest x low ratio | High: step 1 + rest x high ratio | With import.wasm, low | With import.wasm, high | Share of 2 MB, high |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ];
  const variants = [
    {
      label: "wasm-opt -Oz (B)",
      sizeOf: (step: CoreStepSize) => step.withWasmOpt,
      importBuild: "B" as const,
    },
    {
      label: "no wasm-opt (E)",
      sizeOf: (step: CoreStepSize) => step.withoutWasmOpt,
      importBuild: "E" as const,
    },
  ];
  const measures = [
    {
      label: "gzip",
      read: (size: ServedSize) => size.gzipBytes,
      importRead: (size: { gzipBytes: number; brotliBytes: number }) => size.gzipBytes,
    },
    {
      label: "brotli",
      read: (size: ServedSize) => size.brotliBytes,
      importRead: (size: { gzipBytes: number; brotliBytes: number }) => size.brotliBytes,
    },
  ];
  const arithmetic: string[] = [];
  for (const variant of variants) {
    for (const measure of measures) {
      const stepOne = measure.read(variant.sizeOf(stepSize(1)));
      const searchAdded = measure.read(variant.sizeOf(stepSize(2))) - stepOne;
      const exportAdded =
        measure.read(variant.sizeOf(stepSize(3))) - measure.read(variant.sizeOf(stepSize(2)));
      const searchRatio = searchAdded / typescriptSearchAdded;
      const exportRatio = exportAdded / typescriptExportAdded;
      const lowRatio = Math.min(searchRatio, exportRatio);
      const highRatio = Math.max(searchRatio, exportRatio);
      const low = stepOne + typescriptRest * lowRatio;
      const high = stepOne + typescriptRest * highRatio;
      const importBytes = importSizes ? measure.importRead(importSizes[variant.importBuild]) : null;
      const withImportLow = importBytes === null ? "" : bytes(low + importBytes);
      const withImportHigh = importBytes === null ? "" : bytes(high + importBytes);
      const share =
        importBytes === null ? "" : `${(((high + importBytes) / targetBytes) * 100).toFixed(1)}%`;
      lines.push(
        `| ${variant.label} | ${measure.label} | ${bytes(stepOne)} | ${bytes(searchAdded)} | ${ratioText(searchRatio)} | ${bytes(exportAdded)} | ${ratioText(exportRatio)} | ${bytes(low)} | ${bytes(high)} | ${withImportLow} | ${withImportHigh} | ${share} |`,
      );
      arithmetic.push(
        `- ${variant.label}, ${measure.label}: search ratio ${bytes(searchAdded)} / ${bytes(typescriptSearchAdded)} = ${ratioText(searchRatio)}, export ratio ${bytes(exportAdded)} / ${bytes(typescriptExportAdded)} = ${ratioText(exportRatio)}; low ${bytes(stepOne)} + ${bytes(typescriptRest)} x ${ratioText(lowRatio)} = ${bytes(low)}, high ${bytes(stepOne)} + ${bytes(typescriptRest)} x ${ratioText(highRatio)} = ${bytes(high)}${importBytes === null ? "" : `; with import.wasm (${variant.importBuild}, ${bytes(importBytes)}): ${withImportLow} to ${withImportHigh} of the 2,000,000 target`}.`,
      );
    }
  }
  lines.push("", "Arithmetic:", "", ...arithmetic);
  if (!importSizes) {
    lines.push(
      "",
      "`results/import-module.md` has no rows for builds B and E, so the sum is left out.",
    );
  } else {
    lines.push(
      "",
      `import.wasm (part 1, \`results/import-module.md\`): B ${bytes(importSizes.B.gzipBytes)} gzip, ${bytes(importSizes.B.brotliBytes)} brotli; E ${bytes(importSizes.E.gzipBytes)} gzip, ${bytes(importSizes.E.brotliBytes)} brotli. The 2 MB target is taken as 2,000,000 bytes.`,
    );
  }
  return lines;
}

export function writeCoreModuleReport(): void {
  const sizes = readJson<CoreSizes>(coreSizesPath);
  const typescriptSizes = readJson<TypescriptSizes>(typescriptSizesPath);
  const sections: string[][] = [
    [
      "# Core module (`core.wasm` stand-in)",
      "",
      "Written by `spikes/wasm-bundle-size/measure-core-module.ts` and `measure-typescript-core.ts`; rewritten on every run. The module is `core-module/`: the protocol's model types (serde derive), the message envelope and one wasm-bindgen function, `handle_message(message_json)`, that answers `open`, `serialize` and `stats` (step 1), `search` (step 2) and `export` of PostgreSQL SQL (step 3), with the document kept in WebAssembly memory.",
    ],
  ];
  if (sizes) {
    sections.push(wasmStepsSection(sizes), checksSection(sizes), twiggySection(sizes));
  } else {
    sections.push(["## WASM steps", "", "Not measured yet: run `measure-core-module.ts`."]);
  }
  if (typescriptSizes) {
    sections.push(typescriptSection(typescriptSizes));
  } else {
    sections.push([
      "## TypeScript bundles",
      "",
      "Not measured yet: run `measure-typescript-core.ts`.",
    ]);
  }
  if (sizes && typescriptSizes) {
    sections.push(estimateSection(sizes, typescriptSizes));
  }
  writeFileSync(reportPath, `${sections.map((section) => section.join("\n")).join("\n\n")}\n`);
}
