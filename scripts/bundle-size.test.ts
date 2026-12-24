import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { bundleProblems, bundleSizes, wasmProblems, wasmSizes } from "./bundle-size";

const scratchFolder = mkdtempSync(join(tmpdir(), "bundle-size-"));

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

function gzipBytesOf(text: string): number {
  return Bun.gzipSync(Buffer.from(text), { level: 9 }).length;
}

const startEntry = 'import{a}from"../chunks/shared.js";export const start=a;';
const appEntry =
  'import{a}from"../chunks/shared.js";const nodes=[()=>import(`../nodes/0.layout.js`),()=>import(`../nodes/1.page.js`)];const dictionary={"/":[1],"/d/[id]":[2]};export{nodes,dictionary};';
const sharedChunk = 'import"./side-effect.js";export const a=1;';
const sideEffectChunk = "globalThis.loaded=true;";
const layoutNode = "export const layout=1;";
const startPageNode = 'import{a}from"../chunks/shared.js";export const page=a;';
const otherPageNode = 'import{lazy}from"../chunks/lazy.js";export const other=lazy;';
const editorHostChunk = 'import("./code-editor.js");export const host=1;';
const codeEditorChunk =
  'import{a}from"./shared.js";import{g}from"./grammar.js";export const editor="cm-lineNumbers"+a+g;';
const grammarChunk = "export const g=" + "2,".repeat(100) + "2;";
const lazyChunk = "export const lazy=" + "1,".repeat(200) + "1;";

const fakeBuild = {
  "index.html": [
    '<link href="/_app/immutable/chunks/shared.js" rel="modulepreload">',
    '<link href="/_app/immutable/entry/app.page.js" rel="modulepreload">',
    "<script>",
    'import("/_app/immutable/entry/start.page.js").then(() => import("/_app/immutable/entry/app.page.js"));',
    "</script>",
  ].join("\n"),
  "_app/immutable/entry/start.page.js": startEntry,
  "_app/immutable/entry/app.page.js": appEntry,
  "_app/immutable/chunks/shared.js": sharedChunk,
  "_app/immutable/chunks/side-effect.js": sideEffectChunk,
  "_app/immutable/chunks/lazy.js": lazyChunk,
  "_app/immutable/chunks/editor-host.js": editorHostChunk,
  "_app/immutable/chunks/code-editor.js": codeEditorChunk,
  "_app/immutable/chunks/grammar.js": grammarChunk,
  "_app/immutable/nodes/0.layout.js": layoutNode,
  "_app/immutable/nodes/1.page.js": startPageNode,
  "_app/immutable/nodes/2.page.js": otherPageNode,
  "_app/immutable/assets/style.css": "body{margin:0}",
};

describe("bundleSizes", () => {
  test("PF-03.1 the first load is what index.html loads and preloads, the start page's node and their static imports", () => {
    const buildFolder = writeBuild("first-load", fakeBuild);
    const sizes = bundleSizes(buildFolder);
    expect(sizes.firstLoadFiles).toEqual([
      "_app/immutable/chunks/shared.js",
      "_app/immutable/chunks/side-effect.js",
      "_app/immutable/entry/app.page.js",
      "_app/immutable/entry/start.page.js",
      "_app/immutable/nodes/1.page.js",
    ]);
    expect(sizes.firstLoadGzipBytes).toBe(
      [startEntry, appEntry, sharedChunk, sideEffectChunk, startPageNode]
        .map(gzipBytesOf)
        .reduce((total, bytes) => total + bytes, 0),
    );
  });

  test("PF-03.1 the total is every JavaScript file of the build, gzip", () => {
    const buildFolder = writeBuild("total", fakeBuild);
    const allScripts = Object.entries(fakeBuild)
      .filter(([builtPath]) => builtPath.endsWith(".js"))
      .map(([, text]) => text);
    expect(bundleSizes(buildFolder).totalGzipBytes).toBe(
      allScripts.map(gzipBytesOf).reduce((total, bytes) => total + bytes, 0),
    );
  });

  test("CM-01.4 the code editor is the scripts only it loads, not what a page has loaded", () => {
    expect(bundleSizes(writeBuild("code-editor", fakeBuild)).codeEditorGzipBytes).toBe(
      gzipBytesOf(codeEditorChunk) + gzipBytesOf(grammarChunk),
    );
  });

  test("CM-01.4 a build that loads the code editor with a page, or has none, fails loudly", () => {
    const withPage = writeBuild("code-editor-with-page", {
      ...fakeBuild,
      "_app/immutable/chunks/lazy.js": 'import"./code-editor.js";export const lazy=1;',
    });
    expect(() => bundleSizes(withPage)).toThrow("is loaded with a page");
    const withoutEditor = writeBuild("no-code-editor", {
      ...fakeBuild,
      "_app/immutable/chunks/code-editor.js": "export const editor=1;",
    });
    expect(() => bundleSizes(withoutEditor)).toThrow("No script of the build has the code editor");
  });

  test("PF-03.1 a build with source maps measures the same scripts, never a map", () => {
    const withMaps = Object.fromEntries(
      Object.entries(fakeBuild).flatMap(([builtPath, text]) =>
        builtPath.endsWith(".js")
          ? [
              [builtPath, text],
              [`${builtPath}.map`, '{"version":3,"sources":[],"mappings":""}'],
            ]
          : [[builtPath, text]],
      ),
    );
    const sizes = bundleSizes(writeBuild("with-maps", withMaps));
    expect(sizes).toEqual(bundleSizes(writeBuild("without-maps", fakeBuild)));
  });

  test("PF-03.1 a build whose app entry has no start route fails loudly", () => {
    const buildFolder = writeBuild("no-start-route", {
      ...fakeBuild,
      "_app/immutable/entry/app.page.js": 'const dictionary={"/d/[id]":[2]};',
    });
    expect(() => bundleSizes(buildFolder)).toThrow('no route for "/"');
  });
});

describe("bundleProblems", () => {
  const sizes = {
    firstLoadGzipBytes: 1000,
    codeEditorGzipBytes: 2000,
    totalGzipBytes: 5000,
    firstLoadFiles: [],
  };

  test("PF-03.1 sizes within budget are no problem", () => {
    const budget = {
      firstLoadGzipBytes: 1000,
      codeEditorGzipBytes: 2000,
      totalGzipBytes: 5000,
    };
    expect(bundleProblems(sizes, budget)).toEqual([]);
  });

  test("PF-03.1 each budget exceeded is one problem with the measured and budget bytes", () => {
    const budget = { firstLoadGzipBytes: 999, codeEditorGzipBytes: 1999, totalGzipBytes: 4000 };
    expect(bundleProblems(sizes, budget)).toEqual([
      "First load: 1000 bytes gzip, over its budget of 999 bytes",
      "Code editor: 2000 bytes gzip, over its budget of 1999 bytes",
      "Total: 5000 bytes gzip, over its budget of 4000 bytes",
    ]);
  });
});

test("PF-03.1 CM-01.4 performance-budgets.json has every bundle budget", () => {
  const budgets = JSON.parse(
    readFileSync(join(import.meta.dir, "..", "performance-budgets.json"), "utf8"),
  ) as { bundle: Record<string, unknown> };
  expect(budgets.bundle.firstLoadGzipBytes).toBeNumber();
  expect(budgets.bundle.codeEditorGzipBytes).toBeNumber();
  expect(budgets.bundle.totalGzipBytes).toBeNumber();
});

const coreModuleBytes = "core module " + "a".repeat(400);
const importModuleBytes = "import module " + "b,".repeat(900);
const dbmlModuleBytes = "dbml module " + "c;".repeat(300);
const exportModuleBytes = "export module " + "d.".repeat(200);

describe("wasmSizes", () => {
  test("CR-04.10 the WASM sizes are each module's gzip at level 9 and the sum of core and import", () => {
    const buildFolder = writeBuild("wasm-sizes", {
      ...fakeBuild,
      "_app/immutable/assets/core_bg.Ab12.wasm": coreModuleBytes,
      "_app/immutable/assets/import_bg.Cd34.wasm": importModuleBytes,
      "_app/immutable/assets/dbml_bg.Gh78.wasm": dbmlModuleBytes,
      "_app/immutable/assets/export_bg.Ij90.wasm": exportModuleBytes,
    });
    expect(wasmSizes(buildFolder)).toEqual({
      coreGzipBytes: gzipBytesOf(coreModuleBytes),
      importGzipBytes: gzipBytesOf(importModuleBytes),
      dbmlGzipBytes: gzipBytesOf(dbmlModuleBytes),
      exportGzipBytes: gzipBytesOf(exportModuleBytes),
      totalGzipBytes: gzipBytesOf(coreModuleBytes) + gzipBytesOf(importModuleBytes),
    });
  });

  test("CR-04.10 a build missing a module fails loudly", () => {
    const buildFolder = writeBuild("wasm-missing-import", {
      ...fakeBuild,
      "_app/immutable/assets/core_bg.Ab12.wasm": coreModuleBytes,
    });
    expect(() => wasmSizes(buildFolder)).toThrow("Expected one import_bg.*.wasm");
    const twiceFolder = writeBuild("wasm-core-twice", {
      ...fakeBuild,
      "_app/immutable/assets/core_bg.Ab12.wasm": coreModuleBytes,
      "_app/immutable/assets/core_bg.Ef56.wasm": coreModuleBytes,
      "_app/immutable/assets/import_bg.Cd34.wasm": importModuleBytes,
      "_app/immutable/assets/dbml_bg.Gh78.wasm": dbmlModuleBytes,
      "_app/immutable/assets/export_bg.Ij90.wasm": exportModuleBytes,
    });
    expect(() => wasmSizes(twiceFolder)).toThrow("Expected one core_bg.*.wasm");
  });
});

describe("wasmProblems", () => {
  const sizes = {
    coreGzipBytes: 300,
    importGzipBytes: 700,
    dbmlGzipBytes: 200,
    exportGzipBytes: 100,
    totalGzipBytes: 1000,
  };

  test("CR-04.10 WASM sizes within budget are no problem", () => {
    expect(wasmProblems(sizes, sizes)).toEqual([]);
  });

  test("CR-04.10 each WASM budget exceeded is one problem with the measured and budget bytes", () => {
    expect(
      wasmProblems(sizes, {
        coreGzipBytes: 299,
        importGzipBytes: 600,
        dbmlGzipBytes: 199,
        exportGzipBytes: 99,
        totalGzipBytes: 999,
      }),
    ).toEqual([
      "core.wasm: 300 bytes gzip, over its budget of 299 bytes",
      "import.wasm: 700 bytes gzip, over its budget of 600 bytes",
      "dbml.wasm: 200 bytes gzip, over its budget of 199 bytes",
      "export.wasm: 100 bytes gzip, over its budget of 99 bytes",
      "WebAssembly total: 1000 bytes gzip, over its budget of 999 bytes",
    ]);
  });
});

test("CR-04.10 performance-budgets.json has the wasm budgets, every module together at most 2,000,000", () => {
  const budgets = JSON.parse(
    readFileSync(join(import.meta.dir, "..", "performance-budgets.json"), "utf8"),
  ) as { wasm: Record<string, unknown> };
  expect(budgets.wasm.coreGzipBytes).toBeNumber();
  expect(budgets.wasm.importGzipBytes).toBeNumber();
  expect(budgets.wasm.dbmlGzipBytes).toBeNumber();
  expect(budgets.wasm.exportGzipBytes).toBeNumber();
  expect(budgets.wasm.totalGzipBytes).toBeNumber();
  const { totalGzipBytes, dbmlGzipBytes, exportGzipBytes } = budgets.wasm as Record<string, number>;
  expect(totalGzipBytes! + dbmlGzipBytes! + exportGzipBytes!).toBeLessThanOrEqual(2_000_000);
});
