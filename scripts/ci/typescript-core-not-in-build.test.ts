import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { checkBuild, isTypescriptCoreSource } from "./typescript-core-not-in-build";

const scratchFolder = mkdtempSync(join(tmpdir(), "typescript-core-not-in-build-"));

afterAll(() => rmSync(scratchFolder, { recursive: true, force: true }));

/** A small static build: files by their path in the build folder. */
function writeBuild(buildName: string, builtFiles: Record<string, string>): string {
  const buildFolder = join(scratchFolder, buildName);
  for (const [builtPath, text] of Object.entries(builtFiles)) {
    const file = join(buildFolder, builtPath);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text);
  }
  return buildFolder;
}

const sourceMapOf = (sources: string[]) =>
  JSON.stringify({ version: 3, sources, mappings: "", names: [] });

const pageChunk = "export const page=1;";
const workerChunk = "self.onmessage=()=>{};";

describe("the TypeScript core is not in the app build", () => {
  test("CR-04.12 a build whose maps name no TypeScript core module passes", () => {
    const buildFolder = writeBuild("clean", {
      "_app/immutable/chunks/page.js": pageChunk,
      "_app/immutable/chunks/page.js.map": sourceMapOf([
        "../../../../src/lib/core/core-client.ts",
        "../../../../src/lib/core/wasm-core.ts",
      ]),
      "_app/immutable/workers/wasm-core-worker-abc123.js": workerChunk,
      "_app/immutable/workers/wasm-core-worker-abc123.js.map": sourceMapOf([
        "../../../../src/lib/core/wasm-core-worker.ts",
      ]),
    });
    expect(checkBuild(buildFolder)).toEqual([]);
  });

  test("CR-04.12 a build with a TypeScript core module in a worker fails and names it", () => {
    const buildFolder = writeBuild("with-typescript-core", {
      "_app/immutable/chunks/page.js": pageChunk,
      "_app/immutable/chunks/page.js.map": sourceMapOf(["../../../../src/lib/core/core-client.ts"]),
      "_app/immutable/workers/core-worker-def456.js": workerChunk,
      "_app/immutable/workers/core-worker-def456.js.map": sourceMapOf([
        "../../../../src/lib/core/core-worker.ts",
        "../../../../src/lib/core/ts-core/index.ts",
      ]),
    });
    expect(checkBuild(buildFolder)).toEqual([
      "_app/immutable/workers/core-worker-def456.js holds the TypeScript core: ../../../../src/lib/core/core-worker.ts, ../../../../src/lib/core/ts-core/index.ts",
    ]);
  });

  test("CR-04.12 a build without source maps fails", () => {
    const buildFolder = writeBuild("without-maps", {
      "_app/immutable/chunks/page.js": pageChunk,
      "_app/immutable/workers/wasm-core-worker-abc123.js": workerChunk,
    });
    expect(checkBuild(buildFolder)).toEqual([
      "No script has a source map: build with --sourcemap hidden.",
    ]);
  });

  test("CR-04.12 a worker without its source map fails", () => {
    const buildFolder = writeBuild("worker-without-map", {
      "_app/immutable/chunks/page.js": pageChunk,
      "_app/immutable/chunks/page.js.map": sourceMapOf(["../../../../src/lib/core/core-client.ts"]),
      "_app/immutable/workers/core-worker-def456.js": workerChunk,
    });
    expect(checkBuild(buildFolder)).toEqual([
      "_app/immutable/workers/core-worker-def456.js is a worker without its source map.",
    ]);
  });

  test("CR-04.12 a chunk the bundler made of no source module needs no map", () => {
    const buildFolder = writeBuild("generated-chunk", {
      "_app/immutable/chunks/page.js": pageChunk,
      "_app/immutable/chunks/page.js.map": sourceMapOf(["../../../../src/lib/core/core-client.ts"]),
      "_app/immutable/chunks/facade.js": 'import"./page.js";',
    });
    expect(checkBuild(buildFolder)).toEqual([]);
  });

  test("CR-04.12 an empty build fails", () => {
    const buildFolder = writeBuild("empty", { "index.html": "<html></html>" });
    expect(checkBuild(buildFolder)).toEqual(["No scripts under _app/: build the app first."]);
  });

  test("CR-04.12 only the TypeScript core's modules count, not files named like them", () => {
    expect(isTypescriptCoreSource("../../src/lib/core/ts-core/import/sql/parser.ts")).toBe(true);
    expect(isTypescriptCoreSource("/home/runner/work/app/src/lib/core/core-worker.ts")).toBe(true);
    expect(isTypescriptCoreSource("../../src/lib/core/wasm-core-worker.ts")).toBe(false);
    expect(isTypescriptCoreSource("../../src/lib/core/core-worker-script.ts")).toBe(false);
    expect(isTypescriptCoreSource("../../src/lib/features/ts-core-notes.ts")).toBe(false);
  });
});
