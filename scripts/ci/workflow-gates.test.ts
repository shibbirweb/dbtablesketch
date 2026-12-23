import { describe, expect, test } from "bun:test";
import { join } from "node:path";

import { areasFor } from "./changes";
import { failedJobs, macosCheckName, withoutMissingMacos } from "./gate";
import { readWorkflows, type Workflow, workflowProblems } from "./workflow-gates";

const workflowsFolder = join(import.meta.dir, "..", "..", ".github", "workflows");
const workflows = readWorkflows(workflowsFolder);
const ciWorkflow = workflows.find(([file]) => file === "ci.yml")?.[1] as Workflow & {
  jobs: Record<
    string,
    {
      name?: string;
      "runs-on"?: string;
      strategy?: { matrix?: { os?: string[] } };
      steps?: { if?: string; run?: string; uses?: string }[];
    }
  >;
};

const goodWorkflow: Workflow = {
  on: { pull_request: {}, push: { branches: ["develop"] } },
  jobs: {
    build: { "runs-on": "ubuntu-latest" },
    passed: { if: "always()", needs: ["build"] },
  },
};

describe("workflow gates", () => {
  test("DR-02.3 every workflow in the repository follows the gate rules", () => {
    expect(workflows.length).toBeGreaterThan(0);
    const problems = workflows.flatMap(([file, workflow]) => workflowProblems(file, workflow));
    expect(problems).toEqual([]);
  });

  test("DR-02.3 a well-formed workflow has no problems", () => {
    expect(workflowProblems("good.yml", goodWorkflow)).toEqual([]);
  });

  test("DR-02.3 a path-filtered trigger fails", () => {
    const workflow = { ...goodWorkflow, on: { pull_request: { paths: ["crates/**"] } } };
    expect(workflowProblems("paths.yml", workflow)).toEqual([
      "paths.yml: the pull_request trigger filters by path; use a changes job instead",
    ]);
    const ignored = { ...goodWorkflow, on: { push: { "paths-ignore": ["docs/**"] } } };
    expect(workflowProblems("ignore.yml", ignored)).toHaveLength(1);
  });

  test("DR-02.3 a missing gate fails", () => {
    const workflow = { on: {}, jobs: { build: {} } };
    expect(workflowProblems("nogate.yml", workflow)).toEqual(['nogate.yml: no "passed" gate job']);
  });

  test("DR-02.3 a job the gate does not wait for fails", () => {
    const workflow = {
      ...goodWorkflow,
      jobs: { ...goodWorkflow.jobs, lint: {}, passed: { if: "always()", needs: ["build"] } },
    };
    expect(workflowProblems("missing.yml", workflow)).toEqual([
      'missing.yml: the passed gate does not wait for job "lint"',
    ]);
  });

  test("DR-02.3 a gate that does not always run fails", () => {
    const workflow = {
      ...goodWorkflow,
      jobs: { ...goodWorkflow.jobs, passed: { needs: ["build"] } },
    };
    expect(workflowProblems("noalways.yml", workflow)).toEqual([
      "noalways.yml: the passed gate must run with if: always()",
    ]);
  });
});

describe("ci.yml", () => {
  test("DR-02.1 no job can be skipped: only the gate has a job-level if", () => {
    const withIf = Object.entries(ciWorkflow.jobs)
      .filter(([, job]) => "if" in job)
      .map(([name]) => name);
    expect(withIf).toEqual(["passed"]);
  });

  test("DR-02.1 area jobs run as no-ops when their area did not change", () => {
    for (const [job, area] of [
      ["rust", "rust"],
      ["js", "js"],
      ["e2e", "js"],
      ["performance", "canvas"],
      ["sql", "js"],
      ["server-postgres", "rust"],
    ] as const) {
      const steps = ciWorkflow.jobs[job]?.steps ?? [];
      const noOps = steps.filter((step) => step.if === `needs.changes.outputs.${area} != 'true'`);
      expect(noOps).toHaveLength(1);
      expect(noOps[0]?.run).toStartWith("echo ");
      const real = steps.filter((step) => step !== noOps[0]);
      for (const step of real) {
        expect(step.if ?? "").toContain(`needs.changes.outputs.${area} == 'true'`);
      }
    }
    expect(ciWorkflow.jobs.rust?.["runs-on"]).toContain("'ubuntu-latest'");
  });

  test("DR-02.1 the macOS job is a no-op without Rust changes and on every pull request", () => {
    const macosJob = ciWorkflow.jobs["rust-macos"] as {
      "runs-on"?: string;
      env?: Record<string, string>;
      steps?: { if?: string; run?: string }[];
    };
    const runsOnMacos =
      "needs.changes.outputs.rust == 'true' && github.event_name != 'pull_request'";
    expect(macosJob.env?.RUNS_ON_MACOS).toBe(`\${{ ${runsOnMacos} }}`);
    expect(macosJob["runs-on"]).toBe(`\${{ ${runsOnMacos} && 'macos-latest' || 'ubuntu-latest' }}`);
    const [noOp, ...real] = macosJob.steps ?? [];
    expect(noOp?.if).toBe("env.RUNS_ON_MACOS != 'true'");
    expect(noOp?.run).toStartWith("echo ");
    expect(real.length).toBeGreaterThan(0);
    for (const step of real) {
      expect(step.if).toBe("env.RUNS_ON_MACOS == 'true'");
    }
  });

  test("DR-02.1 the server e2e job runs on Rust or JavaScript changes and is a no-op otherwise", () => {
    const steps = ciWorkflow.jobs["server-e2e"]?.steps ?? [];
    const noOps = steps.filter(
      (step) =>
        step.if === "needs.changes.outputs.rust != 'true' && needs.changes.outputs.js != 'true'",
    );
    expect(noOps).toHaveLength(1);
    expect(noOps[0]?.run).toStartWith("echo ");
    const real = steps.filter((step) => step !== noOps[0]);
    expect(real.length).toBeGreaterThan(0);
    for (const step of real) {
      expect(step.if ?? "").toContain(
        "needs.changes.outputs.rust == 'true' || needs.changes.outputs.js == 'true'",
      );
    }
  });

  test("DR-02.1 the changes job maps files to areas", () => {
    expect(areasFor(["docs/plans/PROGRESS.md"])).toEqual({
      rust: false,
      js: false,
      website: false,
      canvas: false,
      docker: false,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["crates/dbtablesketch-core/src/lib.rs"])).toEqual({
      rust: true,
      js: true,
      website: true,
      canvas: true,
      docker: true,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["crates/dbtablesketch-core-harness/src/main.rs"])).toEqual({
      rust: true,
      js: false,
      website: false,
      canvas: false,
      docker: false,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["scripts/ci/gate.ts"])).toEqual({
      rust: false,
      js: true,
      website: false,
      canvas: false,
      docker: false,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor([".github/dependabot.yml"])).toEqual({
      rust: false,
      js: true,
      website: false,
      canvas: false,
      docker: false,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["Cargo.lock", "bun.lock"])).toEqual({
      rust: true,
      js: true,
      website: true,
      canvas: true,
      docker: true,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor([".github/workflows/ci.yml"])).toEqual({
      rust: true,
      js: true,
      website: true,
      canvas: true,
      docker: true,
      dockerRelease: false,
      binaryRelease: false,
    });
    for (const file of [
      ".github/workflows/docker.yml",
      ".github/workflows/beta-publish.yml",
      ".github/workflows/stable-publish.yml",
      "Dockerfile",
      ".dockerignore",
      "scripts/release/docker-tags.ts",
      "scripts/ci/docker-image-checks.ts",
    ]) {
      expect(areasFor([file]).dockerRelease, file).toBe(true);
    }
    expect(areasFor(["crates/dbtablesketch-server/src/main.rs"]).dockerRelease).toBe(false);
    expect(areasFor([".github/workflows/release.yml"]).dockerRelease).toBe(false);
    for (const file of ["scripts/ci/docker-image-size.ts", "performance-budgets.json"]) {
      expect(areasFor([file]).docker, file).toBe(true);
    }
  });

  test("DR-05.9 only release.yml and its scripts build the release binaries on a pull request", () => {
    for (const file of [
      ".github/workflows/release.yml",
      "scripts/release/release-assets.ts",
      "scripts/release/smoke-test-binary.ts",
      "scripts/release/schemas/release-manifest.schema.json",
    ]) {
      expect(areasFor([file]).binaryRelease, file).toBe(true);
    }
    for (const file of [
      ".github/workflows/ci.yml",
      ".github/workflows/docker.yml",
      "crates/dbtablesketch-server/src/main.rs",
      "scripts/release/docker-tags.ts",
      "scripts/release/release-assets.test.ts",
    ]) {
      expect(areasFor([file]).binaryRelease, file).toBe(false);
    }
  });

  test("CR-03.13 the generated protocol types, their check and the cargo config run the Rust job", () => {
    for (const file of [
      "packages/core-protocol/src/generated/Diagram.ts",
      "scripts/ci/generated-protocol-types.ts",
      ".cargo/config.toml",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
    }
    expect(areasFor(["scripts/ci/generated-protocol-types.ts"]).js).toBe(true);
    const runs = (ciWorkflow.jobs.rust?.steps ?? []).map((step) => step.run ?? "");
    expect(runs.some((run) => run.includes("bun scripts/ci/generated-protocol-types.ts"))).toBe(
      true,
    );
  });

  test("CR-03.11 the file format's schema and fixtures run Rust and JavaScript checks", () => {
    for (const file of [
      "packages/file-format/schema/dbtablesketch.schema.json",
      "packages/file-format/fixtures/valid/blog.dbts.json",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
      expect(areasFor([file]).js, file).toBe(true);
    }
    expect(areasFor(["packages/file-format/src/read.ts"]).rust).toBe(false);
  });

  test("CR-03.3 changes to the protocol package run the Rust job, which runs its conformance suite", () => {
    for (const file of [
      "packages/core-protocol/src/requests.ts",
      "packages/core-protocol/conformance/checks/session-checks.ts",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
      expect(areasFor([file]).js, file).toBe(true);
    }
    const runs = (ciWorkflow.jobs.rust?.steps ?? []).map((step) => step.run ?? "");
    expect(runs.some((run) => run.includes("bun test crates/dbtablesketch-core-harness/"))).toBe(
      true,
    );
  });

  test("DR-02.1 the canvas speed check runs on every change to the canvas and what it draws through", () => {
    for (const file of [
      "apps/web/src/lib/features/canvas/canvas-view.svelte",
      "apps/web/src/lib/state/render-cache.svelte.ts",
      "apps/web/src/lib/core/ts-core/render-data.ts",
      "packages/core-protocol/src/render.ts",
      "packages/ui/src/theme.css",
      "performance-budgets.json",
      "apps/web/tests/performance/canvas-speed.spec.ts",
      "apps/web/src/lib/features/canvas-ui/auto-layout.ts",
      "apps/web/tests/performance/auto-layout-speed.spec.ts",
      "apps/web/src/lib/features/shell/diagram-editor.svelte",
      "apps/web/src/lib/features/shell/virtual-window.ts",
      "apps/web/src/lib/features/issues/issues-panel.svelte",
    ]) {
      expect(areasFor([file]).canvas, file).toBe(true);
    }
    for (const file of [
      "apps/web/src/lib/features/inspector/inspector-panel.svelte",
      "docs/wiki/editor/tables.md",
      "scripts/ci/gate.ts",
    ]) {
      expect(areasFor([file]).canvas, file).toBe(false);
    }
  });

  test("WS-01.2 changes to the site's sources run the website workflow", () => {
    for (const file of [
      "website/src/routes/+page.svelte",
      "apps/web/src/app.html",
      "packages/ui/src/theme.css",
      "docs/wiki/getting-started.md",
      "CHANGELOG.md",
      "scripts/build-pages-site.ts",
      "scripts/acceptance.ts",
    ]) {
      expect(areasFor([file]).website, file).toBe(true);
    }
    expect(areasFor(["docs/plans/07-site.md"]).website).toBe(false);
    expect(areasFor(["crates/dbtablesketch-core-harness/src/main.rs"]).website).toBe(false);
  });

  test("DR-02.4 Rust runs on Linux, macOS and Windows, and clippy warnings fail", () => {
    expect(ciWorkflow.jobs.rust?.strategy?.matrix?.os).toEqual(["ubuntu-latest", "windows-latest"]);
    expect(ciWorkflow.jobs["rust-macos"]?.name).toBe(macosCheckName);
    expect(ciWorkflow.jobs["rust-macos"]?.["runs-on"]).toContain("'macos-latest'");
    for (const jobName of ["rust", "rust-macos"]) {
      const runs = (ciWorkflow.jobs[jobName]?.steps ?? []).map((step) => step.run ?? "");
      expect(runs.some((run) => run.includes("cargo clippy") && run.includes("-D warnings"))).toBe(
        true,
      );
      expect(runs.some((run) => run.startsWith("cargo test"))).toBe(true);
    }
  });

  // Ubuntu 26.04 (ubuntu-latest) lacks fonts Playwright's --with-deps installs (#548).
  test("every job that installs Chromium with its system packages runs on Ubuntu 24.04", () => {
    const chromiumJobs = workflows.flatMap(([file, workflow]) =>
      Object.entries(
        workflow.jobs as Record<string, { "runs-on"?: string; steps?: { run?: string }[] }>,
      )
        .filter(([, job]) =>
          (job.steps ?? []).some((step) => step.run?.includes("playwright install --with-deps")),
        )
        .map(([jobName, job]) => ({ job: `${file} ${jobName}`, runner: job["runs-on"] })),
    );
    expect(chromiumJobs.length).toBe(6);
    for (const chromiumJob of chromiumJobs) {
      expect(chromiumJob.runner, chromiumJob.job).toBe("ubuntu-24.04");
    }
  });
});

describe("gate", () => {
  test("DR-02.2 the passed gate fails when any other job fails", () => {
    expect(failedJobs({ a: { result: "success" }, b: { result: "skipped" } })).toEqual([]);
    expect(failedJobs({ a: { result: "success" }, b: { result: "failure" } })).toEqual([
      "b: failure",
    ]);
    expect(failedJobs({ a: { result: "cancelled" } })).toEqual(["a: cancelled"]);
  });

  test("DR-02.2 a pull request passes without macOS only when no runner took the job", () => {
    // What GitHub gave a job no runner took on 2026-12-22 (run 51123843543).
    const needs = { rust: { result: "success" }, "rust-macos": { result: "abandoned" } };
    const macosJob = (conclusion: string, runner_id: number | null) => () => [
      { name: macosCheckName, conclusion, runner_id },
    ];
    const failuresOn = (eventName: string, readJobs: ReturnType<typeof macosJob>) =>
      failedJobs(withoutMissingMacos(needs, eventName, readJobs));

    expect(failuresOn("pull_request", macosJob("cancelled", 0))).toEqual([]);
    expect(failuresOn("pull_request", macosJob("cancelled", null))).toEqual([]);
    // Cancelled while it ran, and a shortage on develop, still fail.
    expect(failuresOn("pull_request", macosJob("cancelled", 7))).toEqual(["rust-macos: abandoned"]);
    expect(failuresOn("push", macosJob("cancelled", 0))).toEqual(["rust-macos: abandoned"]);
    expect(failuresOn("pull_request", () => [])).toEqual(["rust-macos: abandoned"]);

    const cancelledNeeds = { "rust-macos": { result: "cancelled" } };
    expect(
      failedJobs(withoutMissingMacos(cancelledNeeds, "pull_request", macosJob("cancelled", 0))),
    ).toEqual([]);

    const failedNeeds = { "rust-macos": { result: "failure" } };
    expect(
      failedJobs(withoutMissingMacos(failedNeeds, "pull_request", macosJob("failure", 0))),
    ).toEqual(["rust-macos: failure"]);
  });
});
