// Part 2 of the dbml-rs spike (#308): builds `wasm-size/` four ways (without dbml-rs, with its
// grammar, with its grammar and checker, and with a lossless token layer and tree from `logos`
// and `rowan` instead) for `wasm32-unknown-unknown` with the `wasm-release`
// profile (D10, D11), runs the pinned wasm-bindgen CLI (`--target web`), measures each
// `_bg.wasm` raw, gzip level 9 and brotli quality 11, then loads each in Bun and times
// `summarize_dbml` on the generated DBML (median of 10 runs after 2 warm-up runs).
//
//     bun scripts/measure-wasm-size.ts <wasm-bindgen binary> <folder with generated-*-tables.dbml> <output folder>
//
// Prints markdown tables. Run `cargo clean` in `wasm-size/` afterwards.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const [wasmBindgenBinary, generatedFolder, outputFolder] = process.argv.slice(2);
if (!wasmBindgenBinary || !generatedFolder || !outputFolder) {
  console.error(
    "Usage: bun scripts/measure-wasm-size.ts <wasm-bindgen binary> <generated folder> <output folder>",
  );
  process.exit(1);
}

const spikeFolder = resolve(import.meta.dir, "..");
const wasmCrateFolder = join(spikeFolder, "wasm-size");
const cargoOutputFile = join(
  wasmCrateFolder,
  "target/wasm32-unknown-unknown/wasm-release/dbml_rs_wasm_size.wasm",
);
const tableCounts = [500, 1000, 2000];
const warmUpRuns = 2;
const timedRuns = 10;

type Variant = { name: string; features: string[]; description: string };
const variants: Variant[] = [
  { name: "baseline", features: [], description: "without dbml-rs" },
  { name: "grammar", features: ["dbml-grammar"], description: "`parse_dbml_unchecked`" },
  { name: "checked", features: ["dbml-checked"], description: "`parse_dbml` (grammar and checker)" },
  {
    name: "lossless",
    features: ["lossless-libraries"],
    description: "`logos` and `rowan` lossless tokens and tree (no dbml-rs)",
  },
];

function run(command: string[], workingFolder: string): void {
  const result = Bun.spawnSync(command, { cwd: workingFolder, stdout: "inherit", stderr: "inherit" });
  if (result.exitCode !== 0) {
    throw new Error(`${command.join(" ")} failed with exit code ${result.exitCode}`);
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

type SizeRow = { variant: Variant; raw: number; gzip: number; brotli: number; glueGzip: number };
const sizeRows: SizeRow[] = [];
const timingLines: string[] = [];

for (const variant of variants) {
  const featureArguments = variant.features.length > 0 ? ["--features", variant.features.join(",")] : [];
  run(
    ["cargo", "build", "--profile", "wasm-release", "--target", "wasm32-unknown-unknown", ...featureArguments],
    wasmCrateFolder,
  );
  const variantFolder = join(outputFolder, variant.name);
  run([wasmBindgenBinary, "--target", "web", "--out-dir", variantFolder, cargoOutputFile], spikeFolder);

  const wasmBytes = readFileSync(join(variantFolder, "dbml_rs_wasm_size_bg.wasm"));
  const glueBytes = readFileSync(join(variantFolder, "dbml_rs_wasm_size.js"));
  sizeRows.push({
    variant,
    raw: wasmBytes.length,
    gzip: gzipSync(wasmBytes, { level: 9 }).length,
    brotli: brotliCompressSync(wasmBytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: wasmBytes.length },
    }).length,
    glueGzip: gzipSync(glueBytes, { level: 9 }).length,
  });

  if (variant.name === "baseline") {
    continue;
  }
  const glue = await import(join(variantFolder, "dbml_rs_wasm_size.js"));
  glue.initSync({ module: wasmBytes });
  for (const tableCount of tableCounts) {
    const source = readFileSync(join(generatedFolder, `generated-${tableCount}-tables.dbml`), "utf8");
    const summary = glue.summarize_dbml(source);
    for (let index = 0; index < warmUpRuns; index += 1) {
      glue.summarize_dbml(source);
    }
    const durations: number[] = [];
    for (let index = 0; index < timedRuns; index += 1) {
      const started = Bun.nanoseconds();
      glue.summarize_dbml(source);
      durations.push((Bun.nanoseconds() - started) / 1_000_000);
    }
    timingLines.push(
      `| ${variant.description} | ${tableCount} | ${source.length} | ${summary} | ${median(durations).toFixed(2)} | ${Math.min(...durations).toFixed(2)} to ${Math.max(...durations).toFixed(2)} |`,
    );
  }

  if (variant.name === "checked") {
    // Part 1 found a checker panic on `varchar [default: 'new']`; with `panic = "abort"` it traps.
    const panicSource = readFileSync(join(spikeFolder, "fixtures/column-default-string.dbml"), "utf8");
    let panicOutcome: string;
    try {
      panicOutcome = `returned ${glue.summarize_dbml(panicSource)}`;
    } catch (error) {
      panicOutcome = `threw ${(error as Error).name}: ${(error as Error).message}`;
    }
    let afterPanicOutcome: string;
    try {
      afterPanicOutcome = `returned ${glue.summarize_dbml("Table users {\n  id int\n}\n")}`;
    } catch (error) {
      afterPanicOutcome = `threw ${(error as Error).name}: ${(error as Error).message}`;
    }
    timingLines.push(
      `\nChecker panic (\`fixtures/column-default-string.dbml\`) in the checked build: ${panicOutcome}. The next call on the same instance: ${afterPanicOutcome}.`,
    );
  }
}

const baseline = sizeRows[0];
console.log("| Build | Raw | Gzip | Brotli | Glue gzip | Raw added | Gzip added | Brotli added |");
console.log("|---|---:|---:|---:|---:|---:|---:|---:|");
for (const row of sizeRows) {
  console.log(
    `| ${row.variant.description} | ${row.raw} | ${row.gzip} | ${row.brotli} | ${row.glueGzip} | ${row.raw - baseline.raw} | ${row.gzip - baseline.gzip} | ${row.brotli - baseline.brotli} |`,
  );
}
console.log("\n| Build | Tables | Bytes | Result | Median ms | Min to max ms |");
console.log("|---|---:|---:|---|---:|---:|");
for (const line of timingLines) {
  console.log(line);
}
