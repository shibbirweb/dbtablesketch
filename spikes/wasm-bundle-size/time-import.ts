// Times the `import.wasm` stand-in on Bun against the same crate built natively: the 13 SQL
// fixtures and spike #306's generated 1 MiB dump, 2 warm-up runs then 15 timed runs each, and
// checks that every build reads the same counts as native. Then reads a few deeply nested
// expressions in separate processes, so a crash in one does not stop the rest. Saves
// `import-module/pkg/import-timing.json` and rewrites `results/import-module.md`.
//
// Run `bun spikes/wasm-bundle-size/build-and-measure.ts` first, then
// `bun spikes/wasm-bundle-size/time-import.ts`.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import {
  type BuildSizes,
  type DeepNestingResult,
  type DumpTiming,
  type ImportTiming,
  type Timing,
  buildSizesPath,
  crateFolder,
  importTimingPath,
  packageFolder,
  writeImportModuleReport,
} from "./import-module-report.ts";

const repositoryRoot = join(import.meta.dir, "..", "..");
const fixtureFolder = join(repositoryRoot, "apps/web/src/lib/core/ts-core/import/sql/fixtures");
const temporaryFolder = join(homedir(), "prefetch", "dbtablesketch", "wasm-bundle-size");
const nativeTargetFolder = join(crateFolder, "target", "native");
const nativeTimingPath = join(nativeTargetFolder, "release", "native-timing");
/** The same binary without sqlparser's `recursive-protection`, for the deep nesting check only. */
const nativeStdOnlyTargetFolder = join(crateFolder, "target", "native-std-only");
const nativeStdOnlyTimingPath = join(nativeStdOnlyTargetFolder, "release", "native-timing");

const warmUpRuns = 2;
const timedRuns = 15;
const generatedBytes = 1024 * 1024;
/** What spike #306's `generate_sql(1 MiB)` wrote (its `results/speed.md`). */
const expectedGeneratedLength = 1_049_883;

interface Fixture {
  name: string;
  relativePath: string;
  dialectName: "mysql" | "postgresql";
}

/** The 13 fixtures of spike #306's `src/fixtures.rs`, in its order. */
const fixtures: Fixture[] = [
  { name: "online shop", relativePath: "shop-mysql.sql", dialectName: "mysql" },
  { name: "online shop", relativePath: "shop-postgresql.sql", dialectName: "postgresql" },
  { name: "PlanetScale", relativePath: "hosted-dumps/planetscale.sql", dialectName: "mysql" },
  { name: "RDS MySQL", relativePath: "hosted-dumps/rds-mysql.sql", dialectName: "mysql" },
  { name: "Neon", relativePath: "hosted-dumps/neon.sql", dialectName: "postgresql" },
  {
    name: "RDS PostgreSQL",
    relativePath: "hosted-dumps/rds-postgresql.sql",
    dialectName: "postgresql",
  },
  { name: "Supabase", relativePath: "hosted-dumps/supabase.sql", dialectName: "postgresql" },
  { name: "Sakila", relativePath: "real-dumps/sakila/mysql.sql", dialectName: "mysql" },
  { name: "Chinook", relativePath: "real-dumps/chinook/mysql.sql", dialectName: "mysql" },
  { name: "MediaWiki", relativePath: "real-dumps/mediawiki/mysql.sql", dialectName: "mysql" },
  { name: "Pagila", relativePath: "real-dumps/pagila/postgresql.sql", dialectName: "postgresql" },
  { name: "Chinook", relativePath: "real-dumps/chinook/postgresql.sql", dialectName: "postgresql" },
  {
    name: "AdventureWorks",
    relativePath: "real-dumps/adventureworks/postgresql.sql",
    dialectName: "postgresql",
  },
];

// A port of spike #306's `generate_sql` (itself a port of `generateSql` in
// `apps/web/tests/performance/import-speed.spec.ts`); checked byte for byte against the Rust one.
const columnsPerTable = 30;
const columnShapes: [string, string | null][] = [
  ["integer", "0"],
  ["bigint", null],
  ["varchar(120)", "'unknown'"],
  ["text", null],
  ["boolean", "false"],
  ["numeric(12,2)", "0"],
  ["timestamp with time zone", "now()"],
  ["date", null],
  ["jsonb", null],
  ["uuid", null],
];

function tableName(tableNumber: number): string {
  return `import_table_${String(tableNumber).padStart(4, "0")}`;
}

function generateSql(bytes: number): { text: string; tableCount: number } {
  const tableTexts: string[] = [];
  let length = 0;
  let generatedTables = 0;
  while (length < bytes) {
    generatedTables += 1;
    const name = tableName(generatedTables);
    const columnLines = ["  id bigserial PRIMARY KEY"];
    const comments: string[] = [];
    if (generatedTables > 1) {
      columnLines.push(
        `  previous_id bigint NOT NULL REFERENCES ${tableName(generatedTables - 1)} (id)`,
      );
    }
    const firstColumnNumber = columnLines.length + 1;
    for (let columnNumber = firstColumnNumber; columnNumber <= columnsPerTable; columnNumber += 1) {
      const [columnType, defaultValue] = columnShapes[columnNumber % columnShapes.length];
      const columnName = `column_${String(columnNumber).padStart(2, "0")}`;
      const requiredClause = columnNumber % 3 === 0 ? " NOT NULL" : "";
      const defaultClause = defaultValue === null ? "" : ` DEFAULT ${defaultValue}`;
      columnLines.push(`  ${columnName} ${columnType}${requiredClause}${defaultClause}`);
      if (columnNumber % 5 === 0) {
        comments.push(
          `COMMENT ON COLUMN ${name}.${columnName} IS 'Column ${columnNumber} of table ${generatedTables}';`,
        );
      }
    }
    const parts = [
      `CREATE TABLE ${name} (\n${columnLines.join(",\n")}\n);`,
      `CREATE INDEX ${name}_column_03_index ON ${name} (column_03);`,
      ...comments,
      "",
    ];
    const tableText = parts.join("\n");
    length += Buffer.byteLength(tableText) + 1;
    tableTexts.push(tableText);
  }
  return { text: tableTexts.join("\n"), tableCount: generatedTables };
}

interface ImportModule {
  initSync: (options: { module: Uint8Array }) => unknown;
  import_sql: (text: string, dialectName: string) => string;
}

async function loadBuild(buildName: string): Promise<ImportModule> {
  const buildFolder = join(packageFolder, buildName);
  const importModule = (await import(join(buildFolder, "import_module.js"))) as ImportModule;
  importModule.initSync({ module: readFileSync(join(buildFolder, "import_module_bg.wasm")) });
  return importModule;
}

function run(command: string[], timeoutMilliseconds = 600_000) {
  return Bun.spawnSync(command, {
    cwd: crateFolder,
    stdout: "pipe",
    stderr: "pipe",
    timeout: timeoutMilliseconds,
  });
}

function buildNative(targetFolder: string, isRecursionProtected: boolean): void {
  const command = [
    "cargo",
    "build",
    "--release",
    "--bin",
    "native-timing",
    "--target-dir",
    targetFolder,
  ];
  if (!isRecursionProtected) {
    command.push("--no-default-features");
  }
  const result = run(command);
  if (result.exitCode !== 0) {
    throw new Error(`the native build failed:\n${result.stderr.toString().slice(-4000)}`);
  }
}

interface NativeResult {
  summary: unknown;
  median: number | null;
  slowest: number | null;
}

function timeNative(dumpPath: string, dialectName: string): NativeResult {
  const result = run([
    nativeTimingPath,
    dumpPath,
    dialectName,
    String(warmUpRuns),
    String(timedRuns),
  ]);
  if (result.exitCode !== 0) {
    throw new Error(`native-timing failed on ${dumpPath}:\n${result.stderr.toString()}`);
  }
  return JSON.parse(result.stdout.toString()) as NativeResult;
}

function timeWebAssembly(importModule: ImportModule, text: string, dialectName: string): Timing {
  const milliseconds: number[] = [];
  for (let runNumber = 0; runNumber < warmUpRuns + timedRuns; runNumber += 1) {
    const started = performance.now();
    const summary = importModule.import_sql(text, dialectName);
    const elapsed = performance.now() - started;
    if (summary.length === 0) {
      throw new Error("import_sql returned nothing");
    }
    if (runNumber >= warmUpRuns) {
      milliseconds.push(elapsed);
    }
  }
  milliseconds.sort((first, second) => first - second);
  return {
    median: milliseconds[Math.floor(milliseconds.length / 2)],
    slowest: milliseconds[milliseconds.length - 1],
  };
}

interface DumpInput {
  name: string;
  path: string;
  dialectName: string;
}

/** Writes the generated dump and checks it equals what the Rust generator writes. */
function generatedDump(): { input: DumpInput; tableCount: number } {
  const generated = generateSql(generatedBytes);
  const typescriptPath = join(temporaryFolder, "generated-1-mib.sql");
  const rustPath = join(temporaryFolder, "generated-1-mib-from-rust.sql");
  writeFileSync(typescriptPath, generated.text);
  const result = run([nativeTimingPath, "--generated", String(generatedBytes), rustPath]);
  if (result.exitCode !== 0) {
    throw new Error(`native-timing --generated failed:\n${result.stderr.toString()}`);
  }
  const typescriptBytes = readFileSync(typescriptPath);
  if (!typescriptBytes.equals(readFileSync(rustPath))) {
    throw new Error("the TypeScript generator differs from spike #306's generate_sql");
  }
  if (typescriptBytes.length !== expectedGeneratedLength) {
    throw new Error(
      `the generated dump has ${typescriptBytes.length} bytes, not ${expectedGeneratedLength}`,
    );
  }
  return {
    input: {
      name: "generated 1 MiB (PF-03.1 `generateSql`)",
      path: typescriptPath,
      dialectName: "postgresql",
    },
    tableCount: generated.tableCount,
  };
}

interface NestingCase {
  caseName: string;
  defaultExpression: string;
}

function nestedParentheses(depth: number): string {
  return `${"(".repeat(depth)}1${")".repeat(depth)}`;
}

function operatorChain(terms: number): string {
  return Array.from({ length: terms }, () => "1").join(" + ");
}

const nestingCases: NestingCase[] = [
  { caseName: "40 nested parentheses", defaultExpression: nestedParentheses(40) },
  { caseName: "60 nested parentheses", defaultExpression: nestedParentheses(60) },
  { caseName: "2,000 nested parentheses", defaultExpression: nestedParentheses(2000) },
  { caseName: "chain of 1,000 `+`", defaultExpression: operatorChain(1000) },
  { caseName: "chain of 5,000 `+`", defaultExpression: operatorChain(5000) },
  { caseName: "chain of 7,000 `+`", defaultExpression: operatorChain(7000) },
  { caseName: "chain of 10,000 `+`", defaultExpression: operatorChain(10_000) },
  { caseName: "chain of 100,000 `+`", defaultExpression: operatorChain(100_000) },
];

function nestingCaseText(nestingCase: NestingCase): string {
  return `CREATE TABLE nesting_check (\n  id integer PRIMARY KEY,\n  value integer DEFAULT ${nestingCase.defaultExpression}\n);\n`;
}

interface ImportSummary {
  tables: number;
  failed: number;
  first_errors: Record<string, string>;
}

function shortText(text: string): string {
  const oneLine = text.replaceAll(/\s+/g, " ").trim();
  return oneLine.length > 90 ? `${oneLine.slice(0, 90)}...` : oneLine;
}

function nestingOutcome(result: ReturnType<typeof run>): string {
  if (result.exitCode !== 0) {
    const stderrLines = result.stderr
      .toString()
      .trim()
      .split("\n")
      .filter((line) => line.trim() !== "");
    const reason = result.signalCode ?? `exit code ${result.exitCode}`;
    const errorLine =
      stderrLines.find((line) => /error|overflow|abort|panic/i.test(line)) ?? stderrLines.at(-1);
    return `crashed (${reason}): ${shortText(errorLine ?? "no output")}`;
  }
  const output = JSON.parse(result.stdout.toString()) as {
    summary?: ImportSummary;
  } & ImportSummary;
  const summary = output.summary ?? output;
  if (summary.failed === 0 && summary.tables === 1) {
    return "parsed";
  }
  const firstError = Object.values(summary.first_errors)[0] ?? "no message";
  return `error: ${shortText(firstError)}`;
}

function readDeepNesting(buildNames: string[]): DeepNestingResult[] {
  return nestingCases.map((nestingCase) => {
    const casePath = join(
      temporaryFolder,
      `nesting-${nestingCase.caseName.replaceAll(/\W+/g, "-")}.sql`,
    );
    writeFileSync(casePath, nestingCaseText(nestingCase));
    const outcomes: Record<string, string> = {
      native: nestingOutcome(run([nativeTimingPath, casePath, "postgresql", "0", "0"], 60_000)),
      "native std only": nestingOutcome(
        run([nativeStdOnlyTimingPath, casePath, "postgresql", "0", "0"], 60_000),
      ),
    };
    for (const buildName of buildNames) {
      outcomes[buildName] = nestingOutcome(
        run(["bun", import.meta.path, "--deep-nesting", buildName, casePath], 60_000),
      );
    }
    console.log(`${nestingCase.caseName}: ${JSON.stringify(outcomes)}`);
    return { caseName: nestingCase.caseName, outcomes };
  });
}

/** The child process of `readDeepNesting`: one build reads one case and prints the summary. */
async function readOneNestingCase(buildName: string, casePath: string): Promise<void> {
  const importModule = await loadBuild(buildName);
  console.log(importModule.import_sql(readFileSync(casePath, "utf8"), "postgresql"));
}

async function main(): Promise<void> {
  if (!existsSync(buildSizesPath)) {
    throw new Error("run build-and-measure.ts first");
  }
  mkdirSync(temporaryFolder, { recursive: true });
  const buildNames = (JSON.parse(readFileSync(buildSizesPath, "utf8")) as BuildSizes).builds.map(
    (build) => build.build,
  );
  buildNative(nativeTargetFolder, true);
  buildNative(nativeStdOnlyTargetFolder, false);

  const generated = generatedDump();
  const dumps: DumpInput[] = [
    ...fixtures.map((fixture) => ({
      name: `${fixture.name} (\`${fixture.relativePath}\`)`,
      path: join(fixtureFolder, fixture.relativePath),
      dialectName: fixture.dialectName,
    })),
    generated.input,
  ];

  const importModules = new Map<string, ImportModule>();
  for (const buildName of buildNames) {
    importModules.set(buildName, await loadBuild(buildName));
  }

  const dumpTimings: DumpTiming[] = [];
  let generatedCheck = "";
  for (const dump of dumps) {
    const text = readFileSync(dump.path, "utf8");
    const native = timeNative(dump.path, dump.dialectName);
    const nativeSummary = JSON.stringify(native.summary);
    const webAssembly: Record<string, Timing> = {};
    const countsMatch: Record<string, boolean> = {};
    for (const [buildName, importModule] of importModules) {
      const buildSummary = JSON.stringify(
        JSON.parse(importModule.import_sql(text, dump.dialectName)),
      );
      countsMatch[buildName] = buildSummary === nativeSummary;
      webAssembly[buildName] = timeWebAssembly(importModule, text, dump.dialectName);
    }
    if (dump === generated.input) {
      const summary = native.summary as { tables: number; relationships: number };
      generatedCheck = `Generated 1 MiB dump: the TypeScript port of \`generate_sql\` wrote ${Buffer.byteLength(text)} bytes, equal byte for byte to spike #306's Rust \`generate_sql\`, with ${generated.tableCount} tables; the import read ${summary.tables} tables and ${summary.relationships} relationships.`;
    }
    const timing: DumpTiming = {
      dump: dump.name,
      bytes: Buffer.byteLength(text),
      native: { median: native.median ?? 0, slowest: native.slowest ?? 0 },
      webAssembly,
      countsMatch,
      summary: nativeSummary,
    };
    console.log(
      `${timing.dump}: native ${timing.native.median.toFixed(2)} ms, ${buildNames
        .map((buildName) => `${buildName} ${webAssembly[buildName].median.toFixed(2)}`)
        .join(", ")}; counts equal: ${JSON.stringify(countsMatch)}`,
    );
    dumpTimings.push(timing);
  }

  const importTiming: ImportTiming = {
    measuredOn: new Date().toISOString().slice(0, 10),
    warmUpRuns,
    timedRuns,
    generatedCheck,
    dumps: dumpTimings,
    deepNesting: readDeepNesting(buildNames),
  };
  writeFileSync(importTimingPath, `${JSON.stringify(importTiming, null, 2)}\n`);
  writeImportModuleReport();
  console.log("Wrote results/import-module.md");
}

if (process.argv[2] === "--deep-nesting") {
  await readOneNestingCase(process.argv[3], process.argv[4]);
} else if (import.meta.main) {
  await main();
}
