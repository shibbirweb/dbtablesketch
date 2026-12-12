// Bundles the TypeScript code that does what each step of the `core.wasm` stand-in does, and
// the whole TypeScript core with and without `import/`, with `Bun.build` (`minify: true`,
// `target: "browser"`), and records minified and gzip 9 bytes. The step entries are written to
// `~/prefetch/dbtablesketch/wasm-bundle-size/typescript-entries/` and import the repository's
// files by path. Saves `core-module/pkg/typescript-sizes.json` and rewrites
// `results/core-module.md`.
//
// Run from anywhere: `bun spikes/wasm-bundle-size/measure-typescript-core.ts`.

import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";

import {
  type TypescriptBundleSize,
  type TypescriptSizes,
  corePackageFolder,
  typescriptBundleNames,
  typescriptSizesPath,
  writeCoreModuleReport,
} from "./core-module-report.ts";
import { gzipBytes } from "./measure-tools.ts";

const repositoryFolder = join(import.meta.dir, "..", "..");
const typescriptCoreFolder = join(repositoryFolder, "apps", "web", "src", "lib", "core", "ts-core");
const entriesFolder = join(
  homedir(),
  "prefetch",
  "dbtablesketch",
  "wasm-bundle-size",
  "typescript-entries",
);
const importFolderPattern = /\/ts-core\/import\//;

const paths = {
  fileFormat: join(repositoryFolder, "packages", "file-format", "src", "index.ts"),
  envelope: join(repositoryFolder, "packages", "core-protocol", "src", "envelope.ts"),
  search: join(typescriptCoreFolder, "search.ts"),
  writeSql: join(typescriptCoreFolder, "export", "sql", "write-sql.ts"),
  postgresqlDialect: join(typescriptCoreFolder, "export", "sql", "postgresql-dialect.ts"),
  exportFileName: join(typescriptCoreFolder, "export", "export-file-name.ts"),
  coreState: join(typescriptCoreFolder, "core-state.ts"),
  sessionRequests: join(typescriptCoreFolder, "requests", "session-requests.ts"),
  wholeCore: join(typescriptCoreFolder, "index.ts"),
};

/**
 * An entry that answers the same requests as the WASM step: `open` (read and check the file),
 * `serialize`, `stats`, then `search` (step 2) and PostgreSQL `export` (step 3), behind one
 * `handleMessage(messageJson)` that returns the response as JSON, as the stand-in does.
 */
function stepEntry(step: 1 | 2 | 3): string {
  const imports = [
    `import { readDiagramFile, writeDiagramFile } from ${JSON.stringify(paths.fileFormat)};`,
    `import { PROTOCOL_VERSION } from ${JSON.stringify(paths.envelope)};`,
  ];
  const cases: string[] = [];
  if (step >= 2) {
    imports.push(`import { searchDocument } from ${JSON.stringify(paths.search)};`);
    cases.push(`    case "search":
      return { matches: searchDocument(openDocument(), payload.query, payload.limit, payload.match) };`);
  }
  if (step >= 3) {
    imports.push(
      `import { writeSql } from ${JSON.stringify(paths.writeSql)};`,
      `import { postgresqlDialect } from ${JSON.stringify(paths.postgresqlDialect)};`,
      `import { exportFileName } from ${JSON.stringify(paths.exportFileName)};`,
    );
    cases.push(`    case "export": {
      const document = openDocument();
      const options = payload.options ?? {};
      const booleanOption = (name, fallback) => {
        const value = options[name] ?? fallback;
        if (typeof value !== "boolean") {
          throw { code: "invalid_request", message: name + " must be true or false" };
        }
        return value;
      };
      if (payload.format !== "sql" || document.dialect !== "postgresql") {
        throw { code: "unsupported", message: "PostgreSQL SQL only" };
      }
      const text = writeSql(document, postgresqlDialect, {
        includeRecords: booleanOption("include_records", false),
        includeDropStatements: booleanOption("include_drop_statements", false),
        includeComments: booleanOption("include_comments", true),
        wrapInTransaction: booleanOption("wrap_in_transaction", false),
      });
      return { filename: exportFileName(document.name, ".sql"), mime: "application/sql", bytes: text };
    }`);
  }
  return `${imports.join("\n")}

let document = null;
let isReadOnly = false;

function openDocument() {
  if (document === null) {
    throw { code: "no_document", message: "no document is open" };
  }
  return document;
}

function answer(type, payload) {
  switch (type) {
    case "open": {
      const read = readDiagramFile(payload.bytes);
      if (!read.ok) {
        throw { code: "parse_error", message: read.problem?.message ?? "not a diagram" };
      }
      document = read.diagram;
      isReadOnly = read.readOnly;
      return { document_id: document.id, warnings: [], read_only: isReadOnly };
    }
    case "serialize":
      return { bytes: writeDiagramFile(openDocument()) };
    case "stats": {
      const tables = openDocument().schema.tables;
      return {
        tables: tables.length,
        columns: tables.reduce((count, table) => count + table.columns.length, 0),
        relationships: document.schema.relationships.length,
        revision: 0,
      };
    }
${cases.join("\n")}
    default:
      throw { code: "invalid_request", message: "unknown request " + type };
  }
}

export function handleMessage(messageJson) {
  const request = JSON.parse(messageJson);
  try {
    const result = answer(request.type, request.payload);
    return JSON.stringify({ v: PROTOCOL_VERSION, id: request.id, ok: true, revision: 0, result });
  } catch (error) {
    return JSON.stringify({ v: PROTOCOL_VERSION, id: request.id, ok: false, error });
  }
}
`;
}

/** The open and stats path as the TypeScript core wires it, with everything it imports. */
function stepOneAsWiredEntry(): string {
  return `export { CoreState } from ${JSON.stringify(paths.coreState)};
export { sessionRequests } from ${JSON.stringify(paths.sessionRequests)};
`;
}

function wholeCoreEntry(): string {
  return `export { createTypescriptCore } from ${JSON.stringify(paths.wholeCore)};\n`;
}

/**
 * Replaces every module under `ts-core/import/` with a stub that exports the same names as
 * `undefined`, so the bundle holds the whole core except the importers.
 */
const withoutImportPlugin: Bun.BunPlugin = {
  name: "without-import-folder",
  setup(build) {
    const transpiler = new Bun.Transpiler({ loader: "ts" });
    build.onLoad({ filter: importFolderPattern }, async ({ path }) => {
      const { exports } = transpiler.scan(await Bun.file(path).text());
      const lines = exports.map((name) =>
        name === "default" ? "export default undefined;" : `export const ${name} = undefined;`,
      );
      return { contents: lines.join("\n"), loader: "js" };
    });
  },
};

interface Metafile {
  outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }>;
}

/** Where the minified bytes come from, by area of the repository, largest first. */
function bytesByArea(metafile: Metafile): string {
  const areas: [RegExp, string][] = [
    [/node_modules\/ajv-formats\//, "ajv-formats"],
    [/node_modules\/ajv\//, "ajv"],
    [/node_modules\/(fast-uri|json-schema-traverse|fast-deep-equal)\//, "ajv's dependencies"],
    [/node_modules\//, "other packages"],
    [/packages\/file-format\/schema\//, "file-format schema JSON"],
    [/packages\/file-format\//, "file-format code"],
    [/packages\/core-protocol\//, "core-protocol"],
    [/ts-core\/import\//, "ts-core/import"],
    [/ts-core\/validation\//, "ts-core/validation"],
    [/ts-core\/dbml\//, "ts-core/dbml"],
    [/ts-core\/export\//, "ts-core/export"],
    [/ts-core\/type-catalog\//, "ts-core/type-catalog"],
    [/ts-core\/operations\//, "ts-core/operations"],
    [/ts-core\/dialect-conversion\//, "ts-core/dialect-conversion"],
    [/ts-core\//, "ts-core (other files)"],
    [/apps\/web\/src\/lib\//, "app lib (outside ts-core)"],
  ];
  const totals = new Map<string, number>();
  let fileCount = 0;
  for (const output of Object.values(metafile.outputs)) {
    for (const [inputPath, input] of Object.entries(output.inputs)) {
      fileCount += 1;
      const area = areas.find(([pattern]) => pattern.test(inputPath))?.[1] ?? "other";
      totals.set(area, (totals.get(area) ?? 0) + input.bytesInOutput);
    }
  }
  const largest = [...totals.entries()]
    .filter(([, byteCount]) => byteCount > 0)
    .sort((first, second) => second[1] - first[1])
    .map(([area, byteCount]) => `${area} ${byteCount.toLocaleString("en-US")}`);
  return `${fileCount} files; minified bytes by area: ${largest.join(", ")}`;
}

async function measureBundle(
  bundle: string,
  step: number | null,
  files: string,
  entryName: string,
  entryCode: string,
  plugins: Bun.BunPlugin[] = [],
): Promise<TypescriptBundleSize> {
  const entryPath = join(entriesFolder, entryName);
  writeFileSync(entryPath, entryCode);
  const result = await Bun.build({
    entrypoints: [entryPath],
    minify: true,
    target: "browser",
    format: "esm",
    metafile: true,
    plugins,
  });
  if (!result.success || result.outputs.length !== 1) {
    throw new Error(`${bundle} did not build:\n${result.logs.map(String).join("\n")}`);
  }
  const minified = new Uint8Array(await result.outputs[0].arrayBuffer());
  const size: TypescriptBundleSize = {
    bundle,
    step,
    files,
    minifiedBytes: minified.length,
    gzipBytes: gzipBytes(minified),
    note: bytesByArea(result.metafile as unknown as Metafile),
  };
  console.log(`${bundle}: minified ${size.minifiedBytes}, gzip ${size.gzipBytes}`);
  return size;
}

function shown(path: string): string {
  return `\`${relative(repositoryFolder, path)}\``;
}

async function main(): Promise<void> {
  mkdirSync(entriesFolder, { recursive: true });
  mkdirSync(corePackageFolder, { recursive: true });
  const bundles: TypescriptBundleSize[] = [
    await measureBundle(
      typescriptBundleNames.stepOne,
      1,
      `${shown(paths.fileFormat)} (\`readDiagramFile\`, \`writeDiagramFile\`), \`PROTOCOL_VERSION\`, the counts`,
      "step-1-open.js",
      stepEntry(1),
    ),
    await measureBundle(
      typescriptBundleNames.stepOneAsWired,
      1,
      `${shown(paths.coreState)}, ${shown(paths.sessionRequests)}`,
      "step-1-as-wired.js",
      stepOneAsWiredEntry(),
    ),
    await measureBundle(
      typescriptBundleNames.stepTwo,
      2,
      `step 1 and ${shown(paths.search)}`,
      "step-2-search.js",
      stepEntry(2),
    ),
    await measureBundle(
      typescriptBundleNames.stepThree,
      3,
      `step 2 and ${shown(paths.writeSql)}, ${shown(paths.postgresqlDialect)}, ${shown(paths.exportFileName)}`,
      "step-3-export.js",
      stepEntry(3),
    ),
    await measureBundle(
      typescriptBundleNames.wholeWithoutImport,
      null,
      `${shown(paths.wholeCore)}, every \`import/\` module replaced by a stub`,
      "whole-core-without-import.js",
      wholeCoreEntry(),
      [withoutImportPlugin],
    ),
    await measureBundle(
      typescriptBundleNames.wholeWithImport,
      null,
      shown(paths.wholeCore),
      "whole-core-with-import.js",
      wholeCoreEntry(),
    ),
  ];
  const sizes: TypescriptSizes = {
    measuredOn: new Date().toISOString().slice(0, 10),
    bunVersion: Bun.version,
    bundles,
  };
  writeFileSync(typescriptSizesPath, `${JSON.stringify(sizes, null, 2)}\n`);
  writeCoreModuleReport();
  console.log("Wrote results/core-module.md");
}

if (import.meta.main) {
  await main();
}
