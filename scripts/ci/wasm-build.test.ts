// CR-04.1: CI builds the WebAssembly modules with the checksum-checked wasm-bindgen CLI. Read
// from the workflow and the manifests, as CR-03.3's conformance step is (workflow-gates.test.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { cargoBuildArguments, wasmModules } from "../build-wasm";
import { areasFor } from "./changes";
import { exactlyPinnedCrates } from "./exact-crate-pins";
import { pinnedVersionIn, wasmBindgenArchives, wasmBindgenVersion } from "./wasm-bindgen-version";
import { readWorkflows, type Workflow } from "./workflow-gates";

const repositoryRoot = join(import.meta.dir, "..", "..");
const workflowsFolder = join(repositoryRoot, ".github", "workflows");
const ciWorkflow = readWorkflows(workflowsFolder).find(([file]) => file === "ci.yml")?.[1] as
  (Workflow & { jobs: Record<string, { steps?: { if?: string; run?: string }[] }> }) | undefined;
const rustSteps = ciWorkflow?.jobs.rust?.steps ?? [];
type WorkflowStep = { if?: string; run?: string; uses?: string; with?: Record<string, unknown> };
const jobOf = (jobName: string) =>
  ciWorkflow?.jobs[jobName] as { needs?: string[]; steps?: WorkflowStep[] } | undefined;
const readRepositoryFile = (path: string) => readFileSync(join(repositoryRoot, path), "utf8");

/** The index of the Ubuntu step of the Rust job whose command includes `command`, or -1. */
function ubuntuStepIndex(command: string): number {
  return rustSteps.findIndex(
    (step) =>
      (step.run ?? "").includes(command) &&
      (step.if ?? "").includes("needs.changes.outputs.rust == 'true'") &&
      (step.if ?? "").includes("matrix.os == 'ubuntu-latest'"),
  );
}

describe("WebAssembly build in CI", () => {
  test("CR-04.1 the rust job installs the pinned wasm-bindgen CLI, builds the modules and runs their test", () => {
    const installIndex = ubuntuStepIndex("bun scripts/ci/install-wasm-bindgen.ts");
    const buildIndex = ubuntuStepIndex("bun scripts/build-wasm.ts");
    const moduleTestIndex = ubuntuStepIndex("bun test crates/dbtablesketch-wasm/tests/");
    expect(installIndex).toBeGreaterThanOrEqual(0);
    expect(buildIndex).toBeGreaterThan(installIndex);
    expect(moduleTestIndex).toBeGreaterThan(buildIndex);
    expect(ubuntuStepIndex("bun scripts/ci/exact-crate-pins.ts")).toBeGreaterThanOrEqual(0);
    const commands = rustSteps.map((step) => step.run ?? "").join("\n");
    expect(commands).not.toContain("wasm-opt");
    expect(commands).not.toContain("binaryen");
  });

  test("CR-04.1 the CLI is the crate's exact wasm-bindgen version, with a committed sha256 per archive", () => {
    const pinnedVersion = pinnedVersionIn(
      readRepositoryFile("crates/dbtablesketch-wasm/Cargo.toml"),
    );
    expect(pinnedVersion).toBe(wasmBindgenVersion);
    expect(exactlyPinnedCrates.map((pinned) => pinned.name)).toContain("wasm-bindgen");
    expect(wasmBindgenArchives.map((archive) => archive.target)).toContain(
      "x86_64-unknown-linux-musl",
    );
    for (const archive of wasmBindgenArchives) {
      expect(archive.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  test("CR-04.1 core.wasm is built without the import feature and import.wasm, dbml.wasm and export.wasm with their own, on wasm-release", () => {
    expect(wasmModules).toEqual([
      { name: "core", features: [] },
      { name: "import", features: ["import"] },
      { name: "dbml", features: ["dbml-import"], optimizationLevel: 2 },
      { name: "export", features: ["export"] },
    ]);
    for (const wasmModule of wasmModules) {
      const buildArguments = cargoBuildArguments(wasmModule);
      expect(buildArguments).toContain("wasm-release");
      expect(buildArguments).toContain("wasm32-unknown-unknown");
    }
    expect(cargoBuildArguments({ name: "core", features: [] })).not.toContain("--features");
    const crateManifest = Bun.TOML.parse(
      readRepositoryFile("crates/dbtablesketch-wasm/Cargo.toml"),
    ) as {
      features: Record<string, string[]>;
      dependencies: Record<string, { "default-features"?: boolean }>;
    };
    expect(crateManifest.features.default).toEqual([]);
    expect(crateManifest.features["dbml-import"]).toEqual([
      "import-parsers",
      "dbtablesketch-core/dbml-import",
    ]);
    expect(crateManifest.features.import).toEqual(["import-parsers", "dbtablesketch-core/import"]);
    expect(crateManifest.features.export).toEqual([
      "outside-module",
      "dbtablesketch-core/file-exports",
    ]);
    expect(crateManifest.features["import-parsers"]).toEqual(["outside-module"]);
    expect(crateManifest.dependencies["dbtablesketch-core"]?.["default-features"]).toBe(false);
  });

  test("CR-04.1 the wasm-release profile is the spike's: smallest code, LTO, abort on panic, stripped", () => {
    const workspaceManifest = Bun.TOML.parse(readRepositoryFile("Cargo.toml")) as {
      profile: Record<string, Record<string, unknown>>;
    };
    expect(workspaceManifest.profile["wasm-release"]).toEqual({
      inherits: "release",
      "opt-level": "z",
      lto: true,
      "codegen-units": 1,
      panic: "abort",
      strip: true,
    });
  });

  test("CR-04.1 changes to the WebAssembly build scripts run the rust job", () => {
    for (const file of [
      "scripts/build-wasm.ts",
      "scripts/ci/install-wasm-bindgen.ts",
      "scripts/ci/wasm-bindgen-version.ts",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
    }
  });

  test("CR-04.2 the wasm job builds the modules into the app once and every job that builds the app takes them", () => {
    const wasmSteps = jobOf("wasm")?.steps ?? [];
    const runs = wasmSteps.map((step) => step.run ?? "");
    expect(runs.some((run) => run.includes("bun scripts/ci/install-wasm-bindgen.ts"))).toBe(true);
    expect(runs.some((run) => run.includes("bun run build:wasm"))).toBe(true);
    const upload = wasmSteps.find((step) =>
      (step.uses ?? "").startsWith("actions/upload-artifact"),
    );
    expect(upload?.with).toMatchObject({
      name: "wasm-modules",
      path: "apps/web/src/lib/core/wasm-modules/",
    });
    for (const [jobName, buildCommand] of [
      ["js", "bun run check"],
      ["e2e", "bun run test:e2e"],
      ["performance", "bun run test:performance"],
      ["server-e2e", "bun run build:server"],
      ["acceptance", "bun test --pass-with-no-tests ./scripts"],
    ] as const) {
      const job = jobOf(jobName);
      expect(job?.needs, jobName).toContain("wasm");
      const steps = job?.steps ?? [];
      const downloadIndex = steps.findIndex(
        (step) =>
          (step.uses ?? "").startsWith("actions/download-artifact") &&
          step.with?.name === "wasm-modules" &&
          step.with.path === "apps/web/src/lib/core/wasm-modules",
      );
      const buildIndex = steps.findIndex((step) => (step.run ?? "").includes(buildCommand));
      expect(downloadIndex, jobName).toBeGreaterThanOrEqual(0);
      expect(buildIndex, jobName).toBeGreaterThan(downloadIndex);
    }
  });

  test("CR-04.3 the wasm job builds the modules on every change, since the acceptance job always runs the app's suites", () => {
    const wasmJob = ciWorkflow?.jobs.wasm as { if?: string; steps?: WorkflowStep[] } | undefined;
    expect(wasmJob?.if).toBeUndefined();
    const gatedSteps = (wasmJob?.steps ?? []).filter((step) => step.if !== undefined);
    expect(gatedSteps).toEqual([]);
  });

  test("CR-04.2 changes to what the modules are built from run the app's jobs and the site build", () => {
    for (const file of [
      "crates/dbtablesketch-core/src/lib.rs",
      "crates/dbtablesketch-wasm/src/lib.rs",
      "Cargo.lock",
      "rust-toolchain.toml",
      "scripts/build-wasm.ts",
    ]) {
      expect(areasFor([file]).js, file).toBe(true);
      expect(areasFor([file]).website, file).toBe(true);
    }
    expect(areasFor(["crates/dbtablesketch-wasm/README.md"]).js).toBe(false);
    expect(areasFor(["crates/dbtablesketch-core-harness/src/main.rs"]).js).toBe(false);
  });

  test("CR-04.12 changes to what the modules are built from run the speed checks, since the app's core runs from them", () => {
    for (const file of [
      "crates/dbtablesketch-core/src/lib.rs",
      "crates/dbtablesketch-wasm/src/lib.rs",
      "Cargo.lock",
      "rust-toolchain.toml",
      "scripts/build-wasm.ts",
    ]) {
      expect(areasFor([file]).canvas, file).toBe(true);
    }
    expect(areasFor(["crates/dbtablesketch-wasm/README.md"]).canvas).toBe(false);
    expect(areasFor(["crates/dbtablesketch-core-harness/src/main.rs"]).canvas).toBe(false);
  });

  test("CR-04.12 the js job builds the app with hidden source maps and checks the TypeScript core is not in it", () => {
    const runs = (jobOf("js")?.steps ?? []).map((step) => step.run ?? "");
    const buildIndex = runs.findIndex((run) => run.includes("vite build --sourcemap hidden"));
    const checkIndex = runs.findIndex((run) =>
      run.includes("bun scripts/ci/typescript-core-not-in-build.ts"),
    );
    expect(buildIndex).toBeGreaterThanOrEqual(0);
    expect(checkIndex).toBeGreaterThan(buildIndex);
  });
});
