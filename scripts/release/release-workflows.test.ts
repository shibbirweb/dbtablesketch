// Checks the five release workflows from their YAML: pinned actions, least permissions, the
// dry run short-circuits and the publish conditions (docs/plans/08-releases.md, Workflows).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Step = {
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  name?: string;
  env?: Record<string, string>;
};
type Job = {
  "runs-on"?: string;
  strategy?: { "fail-fast"?: boolean; matrix?: unknown };
  permissions?: Record<string, string>;
  needs?: string | string[];
  outputs?: Record<string, string>;
  uses?: string;
  with?: Record<string, unknown>;
  steps?: Step[];
};
type Workflow = {
  on: Record<string, unknown>;
  permissions?: Record<string, string>;
  concurrency?: { group?: string; "cancel-in-progress"?: boolean };
  jobs: Record<string, Job>;
};

const workflowNames = [
  "release-prepare",
  "beta-publish",
  "stable-promote",
  "stable-publish",
  "release",
] as const;
type WorkflowName = (typeof workflowNames)[number];

function readWorkflow(name: WorkflowName): Workflow {
  const workflowPath = join(import.meta.dir, "..", "..", ".github", "workflows", `${name}.yml`);
  return Bun.YAML.parse(readFileSync(workflowPath, "utf8")) as Workflow;
}

function readWorkflowText(name: WorkflowName): string {
  return readFileSync(
    join(import.meta.dir, "..", "..", ".github", "workflows", `${name}.yml`),
    "utf8",
  );
}

function stepsOf(workflow: Workflow, jobName: string): Step[] {
  return workflow.jobs[jobName]?.steps ?? [];
}

function stepNamed(workflow: Workflow, jobName: string, namePart: string): Step {
  const step = stepsOf(workflow, jobName).find((candidate) => candidate.name?.includes(namePart));
  if (step === undefined) {
    throw new Error(`No step named like "${namePart}" in job ${jobName}`);
  }
  return step;
}

const publishCondition =
  "${{ steps.trigger.outputs.is_publish == 'true' && steps.decision.outputs.should_act == 'true' }}";

const publicationJobs = {
  "beta-publish": "publish",
  "stable-promote": "promote",
  "stable-publish": "publish",
} as const;

describe("release workflows", () => {
  test("DR-04.1 every action is pinned to a full commit SHA with its version in a comment", () => {
    for (const name of workflowNames) {
      const usesLines = readWorkflowText(name)
        .split("\n")
        .filter((line) => line.includes("uses:") && !line.includes("uses: ./.github/workflows/"));
      expect(usesLines.length).toBeGreaterThan(0);
      for (const line of usesLines) {
        expect(line).toMatch(/uses: [\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d/);
      }
    }
  });

  test("DR-04.1 top-level permissions are empty and every job grants only what it needs", () => {
    const expectedPermissions: Record<WorkflowName, Record<string, Record<string, string>>> = {
      "release-prepare": {
        prepare: {
          contents: "write",
          "pull-requests": "write",
          actions: "read",
          "security-events": "read",
        },
        passed: { contents: "read" },
      },
      "beta-publish": {
        publish: { contents: "write", "security-events": "read" },
        docker: { contents: "read", packages: "write" },
        passed: { contents: "read" },
      },
      "stable-promote": {
        promote: { contents: "read", "pull-requests": "write" },
        passed: { contents: "read" },
      },
      "stable-publish": {
        publish: { contents: "write", "security-events": "read" },
        docker: { contents: "read", packages: "write" },
        passed: { contents: "read" },
      },
      release: {
        changes: { contents: "read" },
        app: { contents: "read" },
        build: { contents: "read" },
        passed: { contents: "read" },
      },
    };
    for (const name of workflowNames) {
      const workflow = readWorkflow(name);
      expect(workflow.permissions).toEqual({});
      const jobPermissions = Object.fromEntries(
        Object.entries(workflow.jobs).map(([jobName, job]) => [jobName, job.permissions]),
      );
      expect(jobPermissions).toEqual(expectedPermissions[name]);
    }
  });

  test("DR-04.1 Prepare release has the five bump choices and a dry run that defaults to true", () => {
    const workflow = readWorkflow("release-prepare");
    type DispatchInput = { options?: string[]; type?: string; default?: boolean };
    const inputs = (workflow.on.workflow_dispatch as { inputs: Record<string, DispatchInput> })
      .inputs;
    expect(inputs.bump?.options).toEqual(["beta", "patch", "minor", "major", "stable"]);
    expect(inputs.dry_run?.type).toBe("boolean");
    expect(inputs.dry_run?.default).toBe(true);
    expect(Object.keys(workflow.on)).toEqual(["workflow_dispatch"]);
  });

  test("DR-04.1 every Prepare release step after Print is skipped in a dry run", () => {
    const steps = stepsOf(readWorkflow("release-prepare"), "prepare");
    const printIndex = steps.findIndex((step) => step.id === "print");
    expect(printIndex).toBeGreaterThan(-1);
    const stepsAfterPrint = steps.slice(printIndex + 1);
    expect(stepsAfterPrint.length).toBeGreaterThan(0);
    for (const step of stepsAfterPrint) {
      expect(step.if).toBe("${{ !inputs.dry_run }}");
    }
    for (const step of steps.slice(0, printIndex + 1)) {
      expect(step.if ?? "").not.toContain("dry_run");
    }
  });

  test("DR-04.4 Prepare release checks readiness before any step that writes", () => {
    const steps = stepsOf(readWorkflow("release-prepare"), "prepare");
    const readinessIndex = steps.findIndex((step) => step.run?.includes("release.ts readiness"));
    const versionIndex = steps.findIndex((step) => step.id === "version");
    const openIndex = steps.findIndex((step) =>
      step.name?.includes("Open the release pull request"),
    );
    expect(readinessIndex).toBeGreaterThan(-1);
    expect(readinessIndex).toBeLessThan(versionIndex);
    expect(versionIndex).toBeLessThan(openIndex);
    expect(steps[readinessIndex]?.if).toBeUndefined();
  });

  test("DR-04.4 Prepare release runs only from develop and falls back when RELEASE_TOKEN is missing", () => {
    const step = stepNamed(
      readWorkflow("release-prepare"),
      "prepare",
      "Open the release pull request",
    );
    expect(step.env?.GH_TOKEN).toBe("${{ secrets.RELEASE_TOKEN || github.token }}");
    expect(step.run).toContain("close and reopen");
    const guard = stepNamed(readWorkflow("release-prepare"), "prepare", "Only from develop");
    expect(guard.run).toContain("refs/heads/develop");
  });

  test("DR-04.2 and DR-04.3 the publication workflows trigger on a finished CI run and by hand", () => {
    const expectedBranches = {
      "beta-publish": ["develop"],
      "stable-promote": ["develop"],
      "stable-publish": ["main"],
    } as const;
    for (const name of Object.keys(publicationJobs) as (keyof typeof publicationJobs)[]) {
      const workflow = readWorkflow(name);
      expect(Object.keys(workflow.on).sort()).toEqual(["workflow_dispatch", "workflow_run"]);
      expect(workflow.on.workflow_run).toEqual({
        workflows: ["CI"],
        types: ["completed"],
        branches: expectedBranches[name],
      });
      expect(workflow.on.workflow_dispatch).toBeNull();
    }
  });

  test("DR-04.4 only a CI run that passed on a push can publish", () => {
    for (const [name, jobName] of Object.entries(publicationJobs)) {
      const workflow = readWorkflow(name as WorkflowName);
      const trigger = stepsOf(workflow, jobName).find((step) => step.id === "trigger");
      expect(trigger?.run).toBe("bun scripts/release/release.ts publish-trigger");
      expect(trigger?.env).toEqual({
        CI_CONCLUSION: "${{ github.event.workflow_run.conclusion }}",
        CI_EVENT: "${{ github.event.workflow_run.event }}",
      });
    }
  });

  test("DR-04.2 and DR-04.3 the steps that publish or open a pull request need a publish run and a decision", () => {
    const actingSteps: Record<string, string[]> = {
      "beta-publish": ["Publish the pre-release", "Check the published body word for word"],
      "stable-promote": ["Open the pull request into main"],
      "stable-publish": ["Publish the release", "Check the published body word for word"],
    };
    for (const [name, jobName] of Object.entries(publicationJobs)) {
      const workflow = readWorkflow(name as WorkflowName);
      for (const namePart of actingSteps[name] ?? []) {
        expect(stepNamed(workflow, jobName, namePart).if).toBe(publishCondition);
      }
      const decision = stepsOf(workflow, jobName).find((step) => step.id === "decision");
      expect(decision?.run).toBe(`bun scripts/release/release.ts decide ${name}`);
    }
  });

  test("DR-04.4 the code scanning check runs in a dry run too, before anything is published", () => {
    for (const [name, jobName] of [
      ["beta-publish", "publish"],
      ["stable-publish", "publish"],
    ] as const) {
      const steps = stepsOf(readWorkflow(name), jobName);
      const scanningIndex = steps.findIndex((step) =>
        step.run?.includes("release.ts code-scanning"),
      );
      const publishIndex = steps.findIndex((step) => step.if === publishCondition);
      expect(scanningIndex).toBeGreaterThan(-1);
      expect(scanningIndex).toBeLessThan(publishIndex);
      expect(steps[scanningIndex]?.if).toBe("${{ steps.decision.outputs.should_act == 'true' }}");
    }
  });

  test("DR-04.2 beta is a pre-release and DR-04.3 stable is marked latest", () => {
    const betaStep = stepNamed(readWorkflow("beta-publish"), "publish", "Publish the pre-release");
    expect(betaStep.run).toContain("--prerelease");
    expect(betaStep.run).not.toContain("--latest");
    const stableStep = stepNamed(readWorkflow("stable-publish"), "publish", "Publish the release");
    expect(stableStep.run).toContain("--latest");
    expect(stableStep.run).not.toContain("--prerelease");
  });

  test("DR-04.3 the stable promote workflow opens its pull request with a merge commit rule and no squash", () => {
    const step = stepNamed(
      readWorkflow("stable-promote"),
      "promote",
      "Open the pull request into main",
    );
    expect(step.run).not.toContain("--squash");
    expect(step.run).not.toContain("--rebase");
  });

  test("DR-04.2 a release is never created from the workflow's own pull request run or in parallel", () => {
    for (const name of ["beta-publish", "stable-promote", "stable-publish"] as const) {
      const workflow = readWorkflow(name);
      expect(workflow.concurrency).toEqual({
        group: "release-publish",
        "cancel-in-progress": false,
      });
    }
    expect(readWorkflow("release-prepare").concurrency).toEqual({
      group: "release-prepare",
      "cancel-in-progress": false,
    });
  });

  test("SV-02.2 SV-02.7 the publish workflows call docker.yml, which pushes the images only for a published release", () => {
    for (const [name, channel] of [
      ["beta-publish", "beta"],
      ["stable-publish", "stable"],
    ] as const) {
      const workflow = readWorkflow(name);
      const docker = workflow.jobs.docker;
      expect(docker?.uses, name).toBe("./.github/workflows/docker.yml");
      expect(docker?.needs, name).toEqual(["publish"]);
      expect(docker?.with, name).toEqual({
        version: "${{ needs.publish.outputs.docker_version }}",
        channel,
        revision: "${{ github.event.workflow_run.head_sha || github.sha }}",
        dry_run: "${{ needs.publish.outputs.is_published != 'true' }}",
      });
      expect(workflow.jobs.publish?.outputs, name).toEqual({
        docker_version:
          "${{ steps.decision.outputs.should_act == 'true' && steps.decision.outputs.version || '' }}",
        is_published:
          "${{ steps.trigger.outputs.is_publish == 'true' && steps.decision.outputs.should_act == 'true' }}",
      });
      expect(workflow.jobs.passed?.needs, name).toEqual(["publish", "docker"]);
    }
  });

  test("every workflow ends with a passed gate", () => {
    for (const name of workflowNames) {
      const workflow = readWorkflow(name);
      const gateSteps = stepsOf(workflow, "passed");
      expect(gateSteps.some((step) => step.run === "bun scripts/ci/gate.ts")).toBe(true);
    }
  });
});

describe("the release build", () => {
  const releaseWorkflow = readWorkflow("release");
  const buildSteps = stepsOf(releaseWorkflow, "build");
  const publishingPermissions = ["contents", "packages", "id-token", "attestations"];

  test("DR-05.9 a pull request run publishes nothing", () => {
    expect(Object.keys(releaseWorkflow.on).sort()).toEqual([
      "pull_request",
      "workflow_call",
      "workflow_dispatch",
    ]);
    for (const [jobName, job] of Object.entries(releaseWorkflow.jobs)) {
      for (const permission of publishingPermissions) {
        expect(job.permissions?.[permission], `${jobName} ${permission}`).not.toBe("write");
      }
      for (const step of job.steps ?? []) {
        expect(step.uses ?? "", `${jobName} ${step.name ?? step.uses}`).not.toContain(
          "login-action",
        );
        expect(step.run ?? "", `${jobName} ${step.name ?? step.run}`).not.toMatch(
          /\b(docker login|gh release|gh attestation)\b/,
        );
      }
    }
    const plan = stepsOf(releaseWorkflow, "changes").find((step) => step.id === "plan");
    expect(plan?.run).toBe("bun scripts/release/release-assets.ts plan");
    expect(plan?.env?.RELEASE_FILES_CHANGED).toBe("${{ steps.areas.outputs.binaryRelease }}");
  });

  test("DR-05.1 every target builds and packs", () => {
    const build = releaseWorkflow.jobs.build;
    expect(build?.["runs-on"]).toBe("${{ matrix.runner }}");
    expect(build?.strategy).toEqual({
      "fail-fast": false,
      matrix: "${{ fromJSON(needs.changes.outputs.matrix) }}",
    });
    expect(releaseWorkflow.jobs.changes?.outputs?.matrix).toBe("${{ steps.plan.outputs.matrix }}");
    const cargoBuild = buildSteps.find((step) => step.run?.startsWith("cargo build"));
    expect(cargoBuild?.run).toBe(
      'cargo build -p dbtablesketch-server --release --locked --target "$TARGET"',
    );
    const appDownload = buildSteps.findIndex((step) => step.uses?.includes("download-artifact"));
    expect(appDownload).toBeGreaterThan(-1);
    expect(appDownload).toBeLessThan(buildSteps.indexOf(cargoBuild as Step));
    const appBuild = stepNamed(releaseWorkflow, "app", "Build the app in server mode");
    expect(appBuild.run).toBe("bun run build:server");
    const pack = buildSteps.find((step) => step.id === "pack");
    expect(pack?.run).toContain("bun scripts/release/release-assets.ts pack");
  });

  test("DR-05.2 every archive is smoke-tested on its own runner", () => {
    const packIndex = buildSteps.findIndex((step) => step.id === "pack");
    const smokeIndex = buildSteps.findIndex((step) =>
      step.run?.includes("bun scripts/release/smoke-test-binary.ts"),
    );
    const uploadIndex = buildSteps.findIndex((step) => step.uses?.includes("upload-artifact"));
    expect(packIndex).toBeGreaterThan(-1);
    expect(smokeIndex).toBeGreaterThan(packIndex);
    expect(uploadIndex).toBeGreaterThan(smokeIndex);
    expect(buildSteps[smokeIndex]?.run).toContain("--static");
    expect(buildSteps[smokeIndex]?.env?.TARGET_OS).toBe("${{ matrix.os }}");
  });

  test("DR-05.3 the tag check runs before the builds", () => {
    const tagCheck = stepNamed(
      releaseWorkflow,
      "changes",
      "Check the tag against the repository's version",
    );
    expect(tagCheck.run).toBe('bun scripts/release/release-assets.ts check-tag "v$VERSION"');
    expect(releaseWorkflow.jobs.app?.needs).toBe("changes");
    expect(releaseWorkflow.jobs.build?.needs).toEqual(["changes", "app"]);
    expect(releaseWorkflow.jobs.passed?.needs).toEqual(["changes", "app", "build"]);
  });
});
