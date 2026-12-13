// CR-04.1: CI builds both WebAssembly modules with the checksum-checked wasm-bindgen CLI. Read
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
  test("CR-04.1 the rust job installs the pinned wasm-bindgen CLI, builds both modules and runs their test", () => {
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

  test("CR-04.1 core.wasm is built without the import feature and import.wasm with it, on wasm-release", () => {
    expect(wasmModules).toEqual([
      { name: "core", features: [] },
      { name: "import", features: ["import"] },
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
    expect(crateManifest.features.import).toEqual(["dbtablesketch-core/import"]);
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
});
