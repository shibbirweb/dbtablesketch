// Writes `results/import-module.md` from what `build-and-measure.ts` (sizes) and
// `time-import.ts` (speed, deep nesting) saved in `import-module/pkg/`. Both scripts call it,
// so the file is rewritten on every run with every number the last runs measured.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const spikeFolder = import.meta.dir;
export const crateFolder = join(spikeFolder, "import-module");
export const packageFolder = join(crateFolder, "pkg");
export const buildSizesPath = join(packageFolder, "build-sizes.json");
export const importTimingPath = join(packageFolder, "import-timing.json");
const reportPath = join(spikeFolder, "results", "import-module.md");

export interface BuildSize {
  build: string;
  settings: string;
  rawBytes: number;
  gzipBytes: number;
  brotliBytes: number;
  glueGzipBytes: number;
  cargoSeconds: number;
  wasmOptSeconds: number | null;
}

export interface TwiggyItem {
  name: string;
  retainedBytes: number;
  retainedPercent: number;
}

export interface BuildSizes {
  measuredOn: string;
  toolVersions: Record<string, string>;
  builds: BuildSize[];
  twiggyTopRetained: TwiggyItem[] | string;
}

export interface Timing {
  median: number;
  slowest: number;
}

export interface DumpTiming {
  dump: string;
  bytes: number;
  native: Timing;
  /** Keyed by build name (A to E). */
  webAssembly: Record<string, Timing>;
  countsMatch: Record<string, boolean>;
  summary: string;
}

export interface DeepNestingResult {
  caseName: string;
  /** Keyed by runner: `native`, then build names. */
  outcomes: Record<string, string>;
}

export interface ImportTiming {
  measuredOn: string;
  warmUpRuns: number;
  timedRuns: number;
  generatedCheck: string;
  dumps: DumpTiming[];
  deepNesting: DeepNestingResult[];
}

function readJson<Shape>(path: string): Shape | null {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Shape) : null;
}

function formatMilliseconds(milliseconds: number): string {
  return milliseconds.toFixed(2);
}

function sizesSection(sizes: BuildSizes): string {
  const lines = [
    "## Sizes",
    "",
    `Measured ${sizes.measuredOn} by \`bun spikes/wasm-bundle-size/build-and-measure.ts\`. Each build is a clean \`cargo build --release --target wasm32-unknown-unknown --lib\` in its own target folder, then \`wasm-bindgen --target web\`, then \`wasm-opt\` where the settings name it. Bytes of \`import_module_bg.wasm\` as served: raw, gzip level 9 (\`Bun.gzipSync\`), brotli quality 11 (\`brotliCompressSync\`). Glue is \`import_module.js\` (gzip 9). Cargo time is the clean build of the module and every dependency; wasm-opt time apart.`,
    "",
    "| Build | Settings | Raw | Gzip | Brotli | Glue gzip | Cargo s | wasm-opt s |",
    "|---|---|---:|---:|---:|---:|---:|---:|",
  ];
  for (const build of sizes.builds) {
    lines.push(
      `| ${build.build} | ${build.settings} | ${build.rawBytes} | ${build.gzipBytes} | ${build.brotliBytes} | ${build.glueGzipBytes} | ${build.cargoSeconds.toFixed(1)} | ${build.wasmOptSeconds === null ? "none" : build.wasmOptSeconds.toFixed(1)} |`,
    );
  }
  lines.push("", "### Largest items of build B (twiggy, retained size)", "");
  if (typeof sizes.twiggyTopRetained === "string") {
    lines.push(sizes.twiggyTopRetained);
  } else {
    lines.push(
      "Build B rebuilt with `strip = false` and `wasm-opt -Oz -g` so function names stay; the code is the same as B, the name section is extra and not counted in B's sizes above. `twiggy top --retained -n 15`.",
      "",
      "| Item | Retained bytes | Retained % |",
      "|---|---:|---:|",
    );
    for (const item of sizes.twiggyTopRetained) {
      const name = item.name.replaceAll("|", "\\|");
      lines.push(`| \`${name}\` | ${item.retainedBytes} | ${item.retainedPercent.toFixed(2)} |`);
    }
  }
  lines.push("", "### Tool versions", "");
  for (const [tool, version] of Object.entries(sizes.toolVersions)) {
    lines.push(`- ${tool}: ${version}`);
  }
  return lines.join("\n");
}

function speedSection(timing: ImportTiming, buildNames: string[]): string {
  const nestingRunners = ["native", "native std only", ...buildNames];
  const lines = [
    "## Speed",
    "",
    `Measured ${timing.measuredOn} by \`bun spikes/wasm-bundle-size/time-import.ts\`. Each run is one \`import_sql\` call (split, parse every statement, extract, JSON summary): ${timing.warmUpRuns} warm-up runs, then ${timing.timedRuns} timed runs, median shown (slowest in the second table). Native is \`cargo build --release\` of the same crate with sqlparser's default features (as spike #306), timed in Rust with \`Instant\`. WebAssembly is each build's \`pkg/<build>\` loaded in Bun with \`initSync\` and timed with \`performance.now()\`, the text crossing the boundary included. Factor is build B's median over native.`,
    "",
    timing.generatedCheck,
    "",
    `| Dump | Bytes | Native | ${buildNames.join(" | ")} | Factor B | Counts equal |`,
    `|---|---:|---:|${buildNames.map(() => "---:").join("|")}|---:|---|`,
  ];
  for (const dump of timing.dumps) {
    const buildMedians = buildNames.map((buildName) =>
      formatMilliseconds(dump.webAssembly[buildName].median),
    );
    const factor = dump.webAssembly.B.median / dump.native.median;
    const countsEqual = buildNames.every((buildName) => dump.countsMatch[buildName])
      ? "yes"
      : `no (${buildNames.filter((buildName) => !dump.countsMatch[buildName]).join(", ")})`;
    lines.push(
      `| ${dump.dump} | ${dump.bytes} | ${formatMilliseconds(dump.native.median)} | ${buildMedians.join(" | ")} | ${factor.toFixed(2)} | ${countsEqual} |`,
    );
  }
  lines.push(
    "",
    "Slowest run, ms:",
    "",
    `| Dump | Native | ${buildNames.join(" | ")} |`,
    `|---|---:|${buildNames.map(() => "---:").join("|")}|`,
  );
  for (const dump of timing.dumps) {
    const buildSlowest = buildNames.map((buildName) =>
      formatMilliseconds(dump.webAssembly[buildName].slowest),
    );
    lines.push(
      `| ${dump.dump} | ${formatMilliseconds(dump.native.slowest)} | ${buildSlowest.join(" | ")} |`,
    );
  }
  lines.push("", "Counts each dump read (native; every build must give the same JSON):", "");
  for (const dump of timing.dumps) {
    lines.push(`- ${dump.dump}: \`${dump.summary}\``);
  }
  lines.push(
    "",
    "## Deep nesting",
    "",
    "One `CREATE TABLE` whose column default is a deeply nested expression, read natively (8 MiB main thread stack; `native` with sqlparser's default features, `native std only` without `recursive-protection`) and by each build in its own Bun process. sqlparser's parser stops at a recursion depth of 50 (`DEFAULT_REMAINING_DEPTH`) whatever the features; a left-associative chain of binary operators is built in a loop, not counted by that limit, and walked recursively afterwards. Parsed means the statement read with no failure; an error is sqlparser's message; crashed is the process dying, with its error line.",
    "",
    `| Case | ${nestingRunners.join(" | ")} |`,
    `|---|${nestingRunners.map(() => "---").join("|")}|`,
  );
  for (const result of timing.deepNesting) {
    const outcomes = nestingRunners.map((runner) =>
      (result.outcomes[runner] ?? "not run").replaceAll("|", "\\|"),
    );
    lines.push(`| ${result.caseName} | ${outcomes.join(" | ")} |`);
  }
  return lines.join("\n");
}

export function writeImportModuleReport(): void {
  const sizes = readJson<BuildSizes>(buildSizesPath);
  const timing = readJson<ImportTiming>(importTimingPath);
  const sections = [
    "# Import module",
    "",
    "Written by `spikes/wasm-bundle-size/build-and-measure.ts` and `time-import.ts`; rewritten on every run. The module is `import-module/`: spike #306's statement splitter and extraction on sqlparser 0.64.0 behind one wasm-bindgen function, `import_sql(text, dialect_name)`, returning a JSON summary.",
    "",
    sizes === null
      ? "## Sizes\n\nNot measured yet: run `build-and-measure.ts`."
      : sizesSection(sizes),
    "",
    timing === null || sizes === null
      ? "## Speed\n\nNot measured yet: run `time-import.ts` after `build-and-measure.ts`."
      : speedSection(
          timing,
          sizes.builds.map((build) => build.build),
        ),
    "",
  ];
  writeFileSync(reportPath, sections.join("\n"));
}
