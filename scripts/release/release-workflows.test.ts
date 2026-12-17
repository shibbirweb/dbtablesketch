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
  with?: Record<string, unknown>;
  "working-directory"?: string;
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
  concurrency?: { group?: string; "cancel-in-progress"?: boolean | string };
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

function readWorkflow(name: WorkflowName | "docker"): Workflow {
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
        release: {
          contents: "write",
          packages: "write",
          "id-token": "write",
          attestations: "write",
          actions: "write",
        },
        passed: { contents: "read" },
      },
      "stable-promote": {
        promote: { contents: "read", "pull-requests": "write" },
        passed: { contents: "read" },
      },
      "stable-publish": {
        publish: { contents: "write", "security-events": "read" },
        release: {
          contents: "write",
          packages: "write",
          "id-token": "write",
          attestations: "write",
          actions: "write",
        },
        passed: { contents: "read" },
      },
      release: {
        changes: { contents: "read" },
        app: { contents: "read" },
        build: { contents: "read" },
        docker: {
          contents: "read",
          packages: "write",
          "id-token": "write",
          attestations: "write",
        },
        publish: { contents: "write", "id-token": "write", attestations: "write" },
        verify: { contents: "read", attestations: "read" },
        site: { actions: "write" },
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

  test("DR-05.7 SV-02.2 SV-02.7 Publish beta and Publish stable call release.yml for their release, from the tag's commit", () => {
    for (const [name, channel] of [
      ["beta-publish", "beta"],
      ["stable-publish", "stable"],
    ] as const) {
      const workflow = readWorkflow(name);
      const release = workflow.jobs.release;
      expect(release?.uses, name).toBe("./.github/workflows/release.yml");
      expect(release?.needs, name).toEqual(["publish"]);
      expect(release?.with, name).toEqual({
        version: "${{ needs.publish.outputs.release_version }}",
        channel,
        revision: "${{ github.event.workflow_run.head_sha || github.sha }}",
        dry_run: "${{ needs.publish.outputs.is_published != 'true' }}",
      });
      expect(release?.permissions, name).toEqual({
        contents: "write",
        packages: "write",
        "id-token": "write",
        attestations: "write",
        actions: "write",
      });
      expect(workflow.jobs.docker, name).toBeUndefined();
      expect(workflow.jobs.publish?.outputs, name).toEqual({
        release_version:
          "${{ steps.decision.outputs.should_act == 'true' && steps.decision.outputs.version || '' }}",
        is_published:
          "${{ steps.trigger.outputs.is_publish == 'true' && steps.decision.outputs.should_act == 'true' }}",
      });
      expect(workflow.jobs.passed?.needs, name).toEqual(["publish", "release"]);
      // The release is created on the same commit release.yml builds from.
      const create = stepNamed(workflow, "publish", "Publish the");
      expect(create.run).toContain('--target "$COMMIT_SHA"');
      expect(create.env?.COMMIT_SHA).toBe("${{ github.event.workflow_run.head_sha }}");
    }

    // release.yml passes the release through to docker.yml for the image tags of SV-02.2.
    const releaseWorkflow = readWorkflow("release");
    const docker = releaseWorkflow.jobs.docker;
    expect(docker?.uses).toBe("./.github/workflows/docker.yml");
    expect(docker?.with).toEqual({
      version: "${{ needs.changes.outputs.image_version }}",
      channel: "${{ needs.changes.outputs.image_channel }}",
      revision: "${{ needs.changes.outputs.revision }}",
      dry_run: "${{ needs.changes.outputs.is_dry_run == 'true' }}",
    });
    const releaseOn = releaseWorkflow.on as { workflow_call: { inputs: Record<string, unknown> } };
    expect(Object.keys(releaseOn.workflow_call.inputs).sort()).toEqual([
      "channel",
      "dry_run",
      "revision",
      "version",
    ]);

    // Every job that builds checks out the release commit the plan gives (the tag's commit).
    const plan = stepsOf(releaseWorkflow, "changes").find((step) => step.id === "plan");
    expect(plan?.env?.CALLED_REVISION).toBe("${{ inputs.revision }}");
    const changesCheckout = stepsOf(releaseWorkflow, "changes").find((step) =>
      step.uses?.startsWith("actions/checkout@"),
    );
    // Neither the release commit nor a run by hand's tag is checked out where the plan runs (D14).
    expect(changesCheckout?.with?.ref).toBeUndefined();
    expect(changesCheckout?.with?.["fetch-depth"]).toBe(0);
    for (const jobName of ["app", "build", "publish", "verify"]) {
      const checkout = stepsOf(releaseWorkflow, jobName).find((step) =>
        step.uses?.startsWith("actions/checkout@"),
      );
      expect(checkout?.with?.ref, jobName).toBe("${{ needs.changes.outputs.revision }}");
    }
    for (const jobName of ["release", "release-manifest"]) {
      const checkout = stepsOf(readWorkflow("docker"), jobName).find((step) =>
        step.uses?.startsWith("actions/checkout@"),
      );
      expect(checkout?.with?.ref, jobName).toBe("${{ needs.changes.outputs.release_revision }}");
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

/** A step that logs in, attests, or writes to or reads from a published release. */
function publishesOrReadsTheRelease(step: Step): boolean {
  return (
    (step.uses ?? "").includes("login-action") ||
    (step.uses ?? "").includes("attest-build-provenance") ||
    /\b(docker login|gh release|gh attestation)\b/.test(step.run ?? "")
  );
}

describe("the release build", () => {
  const releaseWorkflow = readWorkflow("release");
  const buildSteps = stepsOf(releaseWorkflow, "build");
  const publishingPermissions = ["contents", "packages", "id-token", "attestations"];

  test("DR-05.9 a pull request run publishes nothing: only the publish jobs can write, and only off a dry run", () => {
    expect(Object.keys(releaseWorkflow.on).sort()).toEqual([
      "pull_request",
      "workflow_call",
      "workflow_dispatch",
    ]);
    const writingJobs = (workflow: Workflow): string[] =>
      Object.entries(workflow.jobs)
        .filter(([, job]) =>
          publishingPermissions.some((permission) => job.permissions?.[permission] === "write"),
        )
        .map(([jobName]) => jobName);
    expect(writingJobs(releaseWorkflow)).toEqual(["docker", "publish"]);
    const dockerWorkflow = readWorkflow("docker");
    expect(writingJobs(dockerWorkflow)).toEqual(["release", "release-manifest"]);

    const releaseGuard = "needs.changes.outputs.is_dry_run != 'true'";
    const dockerGuard = "needs.changes.outputs.release_dry_run != 'true'";
    for (const [workflow, guard, publishingJobs] of [
      [releaseWorkflow, releaseGuard, ["publish", "verify"]],
      [dockerWorkflow, dockerGuard, ["release", "release-manifest"]],
    ] as const) {
      for (const [jobName, job] of Object.entries(workflow.jobs)) {
        const stepsThatPublish = (job.steps ?? []).filter(publishesOrReadsTheRelease);
        if (!(publishingJobs as readonly string[]).includes(jobName)) {
          expect(
            stepsThatPublish.map((step) => step.name),
            jobName,
          ).toEqual([]);
        }
        for (const step of stepsThatPublish) {
          expect(step.if ?? "", `${jobName} ${step.name}`).toContain(guard);
        }
      }
    }
    expect(stepsOf(releaseWorkflow, "publish").filter(publishesOrReadsTheRelease).length).toBe(2);
    expect(stepsOf(releaseWorkflow, "verify").filter(publishesOrReadsTheRelease).length).toBe(3);

    const plan = stepsOf(releaseWorkflow, "changes").find((step) => step.id === "plan");
    expect(plan?.run).toBe("bun scripts/release/release-assets.ts plan");
    expect(plan?.env?.RELEASE_FILES_CHANGED).toBe("${{ steps.areas.outputs.binaryRelease }}");
  });

  test("DR-05.8 the image push waits for every build and smoke test", () => {
    const docker = releaseWorkflow.jobs.docker;
    expect(docker?.needs).toEqual(["changes", "app", "build"]);
    expect(docker?.uses).toBe("./.github/workflows/docker.yml");
    expect(releaseWorkflow.jobs.verify?.needs).toContain("docker");
    // In docker.yml only the release jobs push, and only off a dry run (the DR-05.9 test).
    const dockerWorkflow = readWorkflow("docker");
    expect(dockerWorkflow.jobs["release-manifest"]?.needs).toEqual(["changes", "release"]);
  });

  test("DR-05.8 a run by hand rebuilds an existing tag without creating a release", () => {
    const dispatch = releaseWorkflow.on.workflow_dispatch as {
      inputs: Record<string, { type?: string; default?: string }>;
    };
    expect(dispatch.inputs.tag).toMatchObject({ type: "string", default: "" });
    const plan = stepsOf(releaseWorkflow, "changes").find((step) => step.id === "plan");
    expect(plan?.env?.DISPATCH_TAG).toBe("${{ inputs.tag }}");
    expect(releaseWorkflow.jobs.changes?.outputs?.release_tag).toBe(
      "${{ steps.plan.outputs.release_tag }}",
    );
    // A rebuild is never cancelled by another run, so it never stops halfway through an upload.
    expect(releaseWorkflow.concurrency?.group).toContain(
      "inputs.tag && format('rebuild-{0}', inputs.tag)",
    );
    expect(releaseWorkflow.concurrency?.["cancel-in-progress"]).toBe(
      "${{ !(inputs.channel || inputs.tag) }}",
    );
  });

  test("DR-05.8 nothing is published from a failed build", () => {
    expect(releaseWorkflow.jobs.publish?.needs).toEqual(["changes", "app", "build"]);
    expect(releaseWorkflow.jobs.verify?.needs).toEqual(["changes", "docker", "publish"]);
    const upload = stepNamed(releaseWorkflow, "publish", "Upload the assets to the release");
    expect(upload.run).toBe(
      'gh release upload "$RELEASE_TAG" "$ASSETS_FOLDER"/* --clobber --repo "$GITHUB_REPOSITORY"',
    );
    expect(upload.env?.RELEASE_TAG).toBe("${{ needs.changes.outputs.release_tag }}");
    for (const [jobName, job] of Object.entries(releaseWorkflow.jobs)) {
      for (const step of job.steps ?? []) {
        expect(step.run ?? "", `${jobName} ${step.name}`).not.toContain("gh release create");
      }
    }
  });

  test("DR-05.4 SHA256SUMS is written after the manifest and checked after the upload", () => {
    const publishSteps = stepsOf(releaseWorkflow, "publish");
    const download = publishSteps.find((step) => step.uses?.includes("download-artifact"));
    expect(download?.with).toEqual({
      pattern: "release-archive-*",
      path: "${{ runner.temp }}/release-assets",
      "merge-multiple": true,
    });
    const write = stepNamed(
      releaseWorkflow,
      "publish",
      "Write release-manifest.json, then SHA256SUMS",
    );
    const lines = (write.run ?? "").split("\n");
    const manifestLine = lines.findIndex((line) => line.includes("release-assets.ts manifest"));
    const sumsLine = lines.findIndex((line) => line.includes("release-assets.ts sums"));
    expect(manifestLine).toBeGreaterThan(-1);
    expect(sumsLine).toBeGreaterThan(manifestLine);
    expect(lines[manifestLine]).toContain('--channel "$CHANNEL"');
    expect(write.env?.CHANNEL).toBe("${{ needs.changes.outputs.channel }}");
    expect(write.run).toContain("sha256sum -c SHA256SUMS");
    expect(publishSteps.indexOf(write)).toBeLessThan(
      publishSteps.indexOf(stepNamed(releaseWorkflow, "publish", "Upload the assets")),
    );

    const verifySteps = stepsOf(releaseWorkflow, "verify");
    const releaseDownload = stepNamed(releaseWorkflow, "verify", "Download every asset");
    expect(releaseDownload.run).toBe(
      'gh release download "$RELEASE_TAG" --dir "$DOWNLOAD_FOLDER" --repo "$GITHUB_REPOSITORY"',
    );
    const sumsCheck = stepNamed(releaseWorkflow, "verify", "Check every asset against SHA256SUMS");
    expect(sumsCheck.run).toBe("sha256sum -c SHA256SUMS");
    expect(sumsCheck["working-directory"]).toBe("${{ runner.temp }}/release-download");
    const manifestCheck = stepNamed(
      releaseWorkflow,
      "verify",
      "Check the manifest against the release",
    );
    expect(manifestCheck.run).toBe(
      'bun scripts/release/release-assets.ts verify "$DOWNLOAD_FOLDER"',
    );
    expect(verifySteps.indexOf(releaseDownload)).toBeLessThan(verifySteps.indexOf(sumsCheck));
    expect(verifySteps.indexOf(sumsCheck)).toBeLessThan(verifySteps.indexOf(manifestCheck));
  });

  test("DR-05.5 the archives and the image are attested and verified", () => {
    const attestAction = "actions/attest-build-provenance@";
    const archiveAttest = stepNamed(releaseWorkflow, "publish", "Attest the archives");
    expect(archiveAttest.uses).toStartWith(attestAction);
    expect(archiveAttest.with).toEqual({
      "subject-path": "${{ runner.temp }}/release-assets/dbtablesketch-*",
    });
    const publishSteps = stepsOf(releaseWorkflow, "publish");
    expect(publishSteps.indexOf(archiveAttest)).toBeLessThan(
      publishSteps.indexOf(stepNamed(releaseWorkflow, "publish", "Upload the assets")),
    );

    const dockerWorkflow = readWorkflow("docker");
    const imageAttest = stepNamed(dockerWorkflow, "release-manifest", "Attest the image");
    expect(imageAttest.uses).toStartWith(attestAction);
    expect(imageAttest.with).toEqual({
      "subject-name": "ghcr.io/shibbirweb/dbtablesketch",
      "subject-digest": "${{ steps.image_digest.outputs.digest }}",
      "push-to-registry": true,
      "create-storage-record": false,
    });
    const manifestSteps = stepsOf(dockerWorkflow, "release-manifest");
    const digest = manifestSteps.find((step) => step.id === "image_digest");
    const create = stepNamed(dockerWorkflow, "release-manifest", "Create the manifest list");
    expect(digest?.run).toContain("docker buildx imagetools inspect");
    expect(manifestSteps.indexOf(create)).toBeLessThan(manifestSteps.indexOf(digest as Step));
    expect(manifestSteps.indexOf(digest as Step)).toBeLessThan(manifestSteps.indexOf(imageAttest));
    expect(dockerWorkflow.jobs["release-manifest"]?.permissions).toEqual({
      contents: "read",
      packages: "write",
      "id-token": "write",
      attestations: "write",
    });

    const archiveVerify = stepNamed(releaseWorkflow, "verify", "Verify the Linux x86_64 archive");
    expect(archiveVerify.run).toBe(
      'gh attestation verify "$DOWNLOAD_FOLDER/dbtablesketch-$VERSION-x86_64-unknown-linux-musl.tar.gz" --repo "$GITHUB_REPOSITORY"',
    );
    const imageVerify = stepNamed(releaseWorkflow, "verify", "Verify the Docker image");
    expect(imageVerify.run).toBe(
      'gh attestation verify "oci://ghcr.io/shibbirweb/dbtablesketch:$VERSION" --repo "$GITHUB_REPOSITORY"',
    );
    expect(imageVerify.if).toContain("needs.changes.outputs.image_version != ''");
    const verifySteps = stepsOf(releaseWorkflow, "verify");
    const manifestCheck = stepNamed(
      releaseWorkflow,
      "verify",
      "Check the manifest against the release",
    );
    expect(verifySteps.indexOf(manifestCheck)).toBeLessThan(verifySteps.indexOf(archiveVerify));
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
    expect(tagCheck.run).toBe(
      'bun scripts/release/release-assets.ts check-tag "v$VERSION" --revision "$REVISION"',
    );
    expect(tagCheck.env?.REVISION).toBe("${{ steps.plan.outputs.revision }}");
    expect(releaseWorkflow.jobs.app?.needs).toBe("changes");
    expect(releaseWorkflow.jobs.build?.needs).toEqual(["changes", "app"]);
    expect(releaseWorkflow.jobs.passed?.needs).toEqual([
      "changes",
      "app",
      "build",
      "docker",
      "publish",
      "verify",
      "site",
    ]);
  });

  test("WS-07.6 a published release starts website.yml on develop once its assets are verified", () => {
    const site = releaseWorkflow.jobs.site;
    expect(site?.needs).toEqual(["changes", "verify"]);
    expect(site?.["runs-on"]).toBe("ubuntu-latest");
    expect(site?.permissions).toEqual({ actions: "write" });
    const rebuild = stepNamed(
      releaseWorkflow,
      "site",
      "Rebuild the site so /download/ shows this release",
    );
    expect(rebuild.run).toBe(
      'gh workflow run website.yml --ref develop --repo "$GITHUB_REPOSITORY"',
    );
    expect(rebuild.env?.GH_TOKEN).toBe("${{ github.token }}");
    // A dry run published nothing, so it never starts a deploy.
    expect(rebuild.if).toBe("needs.changes.outputs.is_dry_run != 'true'");
    const otherSteps = stepsOf(releaseWorkflow, "site").filter((step) => step !== rebuild);
    for (const step of otherSteps) {
      expect(step.if).toBe("needs.changes.outputs.is_dry_run == 'true'");
      expect(step.run ?? "").not.toContain("gh ");
    }
    expect(releaseWorkflow.jobs.passed?.needs).toContain("site");
    // website.yml takes a run by hand and deploys a run on develop that is not a pull request.
    const websiteWorkflowPath = join(
      import.meta.dir,
      "..",
      "..",
      ".github",
      "workflows",
      "website.yml",
    );
    const websiteWorkflow = Bun.YAML.parse(readFileSync(websiteWorkflowPath, "utf8")) as Workflow;
    expect(Object.keys(websiteWorkflow.on)).toContain("workflow_dispatch");
    const deploy = websiteWorkflow.jobs.changes?.steps?.find((step) => step.id === "deploy");
    expect(deploy?.run).toContain('[ "$GIT_REF" = "refs/heads/develop" ]');
  });
});
