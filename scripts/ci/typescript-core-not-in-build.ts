// Checks that the TypeScript core is not in the app build (CR-04.12): the app runs the Rust core
// from WebAssembly, and the TypeScript core (`apps/web/src/lib/core/ts-core/` and its worker,
// `core-worker.ts`) stays in tests as the reference. Minified JavaScript names no source files,
// so the check reads the build's hidden source maps: no map may list a TypeScript core module in
// its `sources`. The bundler writes no map for a chunk made of no source module (a re-export
// facade, its runtime, the preload helper), so those are left out; but a build with no map at
// all, or a worker (where a core runs) without its map, fails, so a build without maps cannot
// pass.
//
//     (cd apps/web && bunx --bun vite build --sourcemap hidden)
//     bun scripts/ci/typescript-core-not-in-build.ts   # reads apps/web/build, exits 1 on a find
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/** Source paths of the TypeScript core, as a map's `sources` name them (relative or absolute). */
const typescriptCorePatterns = [/(^|\/)lib\/core\/ts-core\//, /(^|\/)lib\/core\/core-worker\.ts$/];

/** What the check found: TypeScript core modules by the built file they are in, and the files with no map. */
export type TypescriptCoreFinding = {
  typescriptCoreModules: { builtFile: string; sources: string[] }[];
  filesWithoutMap: string[];
};

function scriptsUnder(folder: string): string[] {
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".js"))
    .map((path) => join(folder, path))
    .sort();
}

/** Whether a built script is a Web Worker's bundle (`_app/immutable/workers/`). */
function isWorkerScript(builtFile: string): boolean {
  return builtFile.replaceAll("\\", "/").includes("/workers/");
}

/** Whether a map source is a TypeScript core module. */
export function isTypescriptCoreSource(source: string): boolean {
  return typescriptCorePatterns.some((pattern) => pattern.test(source.replaceAll("\\", "/")));
}

/** Reads every script's source map in `buildFolder/_app` and lists the TypeScript core's modules. */
export function findTypescriptCore(buildFolder: string): TypescriptCoreFinding {
  const finding: TypescriptCoreFinding = { typescriptCoreModules: [], filesWithoutMap: [] };
  for (const scriptPath of scriptsUnder(join(buildFolder, "_app"))) {
    const builtFile = relative(buildFolder, scriptPath);
    const mapPath = `${scriptPath}.map`;
    if (!existsSync(mapPath)) {
      finding.filesWithoutMap.push(builtFile);
      continue;
    }
    const sourceMap = JSON.parse(readFileSync(mapPath, "utf8")) as { sources?: unknown };
    const sources = Array.isArray(sourceMap.sources)
      ? sourceMap.sources.filter((source): source is string => typeof source === "string")
      : [];
    const typescriptCoreSources = sources.filter(isTypescriptCoreSource);
    if (typescriptCoreSources.length > 0) {
      finding.typescriptCoreModules.push({ builtFile, sources: typescriptCoreSources });
    }
  }
  return finding;
}

/** The problems in a finding, one line each; empty when the build has no TypeScript core. */
export function typescriptCoreProblems(
  finding: TypescriptCoreFinding,
  scriptCount: number,
): string[] {
  const problems: string[] = [];
  if (scriptCount === 0) {
    problems.push("No scripts under _app/: build the app first.");
  } else if (finding.filesWithoutMap.length === scriptCount) {
    problems.push("No script has a source map: build with --sourcemap hidden.");
  } else {
    for (const builtFile of finding.filesWithoutMap.filter(isWorkerScript)) {
      problems.push(`${builtFile} is a worker without its source map.`);
    }
  }
  for (const { builtFile, sources } of finding.typescriptCoreModules) {
    problems.push(`${builtFile} holds the TypeScript core: ${sources.join(", ")}`);
  }
  return problems;
}

/** Checks a build folder; the problems, empty when it passes. */
export function checkBuild(buildFolder: string): string[] {
  const scriptCount = scriptsUnder(join(buildFolder, "_app")).length;
  return typescriptCoreProblems(findTypescriptCore(buildFolder), scriptCount);
}

if (import.meta.main) {
  const buildFolder = process.argv[2] ?? join(import.meta.dir, "..", "..", "apps", "web", "build");
  const problems = checkBuild(buildFolder);
  if (problems.length > 0) {
    console.error(
      "The TypeScript core is in the app build, or the build cannot be read (CR-04.12):",
    );
    for (const problem of problems) {
      console.error(`- ${problem}`);
    }
    process.exit(1);
  }
  console.log(
    `No TypeScript core module in the app build (${scriptsUnder(join(buildFolder, "_app")).length} scripts checked).`,
  );
}
