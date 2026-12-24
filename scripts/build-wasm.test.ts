import { expect, test } from "bun:test";
import { join } from "node:path";

import {
  builtModuleFile,
  cargoBuildArguments,
  cargoOutputFile,
  defaultOutputFolder,
  gzipBytes,
  outputFolderFrom,
  shortPathArguments,
  wasmBindgenArguments,
} from "./build-wasm";

test("the output folder is target/wasm-modules unless --out names one", () => {
  expect(outputFolderFrom([])).toBe(defaultOutputFolder);
  expect(defaultOutputFolder).toBe(join("target", "wasm-modules"));
  expect(outputFolderFrom(["--out", "apps/web/static/wasm"])).toBe("apps/web/static/wasm");
  expect(outputFolderFrom(["--out"])).toBe(defaultOutputFolder);
});

test("each module is one cargo build of the wasm crate, import with its feature", () => {
  expect(cargoBuildArguments({ name: "core", features: [] })).toEqual([
    "build",
    "-p",
    "dbtablesketch-wasm",
    "--profile",
    "wasm-release",
    "--target",
    "wasm32-unknown-unknown",
    "--locked",
  ]);
  expect(cargoBuildArguments({ name: "import", features: ["import"] }).slice(-2)).toEqual([
    "--features",
    "import",
  ]);
  const fastModule = { name: "dbml", features: ["dbml-import"], optimizationLevel: 2 };
  expect(cargoBuildArguments(fastModule).slice(-2)).toEqual([
    "--config",
    "profile.wasm-release.opt-level=2",
  ]);
});

test("panic messages name a crate's file without cargo's folder, for the WebAssembly target alone", () => {
  expect(shortPathArguments(["/home/me/.cargo/registry/src/index.crates.io-1"])).toEqual([
    "--config",
    'target.wasm32-unknown-unknown.rustflags=["--remap-path-prefix=/home/me/.cargo/registry/src/index.crates.io-1/="]',
  ]);
});

test("wasm-bindgen writes each module's web glue into its own folder", () => {
  const importModule = { name: "import", features: ["import"] };
  expect(wasmBindgenArguments(importModule, "out")).toEqual([
    "--target",
    "web",
    "--out-dir",
    join("out", "import"),
    "--out-name",
    "import",
    cargoOutputFile,
  ]);
  expect(builtModuleFile(importModule, "out")).toBe(join("out", "import", "import_bg.wasm"));
});

test("sizes are gzip at level 9", () => {
  const repeated = new TextEncoder().encode("table ".repeat(1000));
  expect(gzipBytes(repeated)).toBe(Bun.gzipSync(repeated, { level: 9 }).byteLength);
  expect(gzipBytes(repeated)).toBeLessThan(repeated.byteLength);
});
