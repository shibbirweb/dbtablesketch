// The Docker workflow builds and tests the server image on every pull request and push to
// develop, and only its release jobs may log in to a registry or push an image, and only when a
// publish workflow calls it for a release that is not a dry run (SV-02.1, SV-02.2, SV-02.7).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Step = {
  if?: string;
  name?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
};
type Job = {
  name?: string;
  needs?: string | string[];
  "runs-on"?: string;
  strategy?: { matrix?: { include?: Record<string, string>[] } };
  permissions?: Record<string, string> | string;
  steps?: Step[];
};
type WorkflowCallInput = { type?: string; required?: boolean; default?: unknown };
type DockerWorkflow = {
  on: Record<string, unknown>;
  permissions?: Record<string, string> | string;
  jobs: Record<string, Job>;
};

/** The only jobs allowed to log in and push: `release` and `release-*`. */
function isReleaseJob(jobName: string): boolean {
  return jobName === "release" || jobName.startsWith("release-");
}

const releaseCondition = "needs.changes.outputs.release == 'true'";
const publishCondition = "needs.changes.outputs.release_dry_run != 'true'";

const dockerWorkflow = Bun.YAML.parse(
  readFileSync(join(import.meta.dir, "..", "..", ".github", "workflows", "docker.yml"), "utf8"),
) as DockerWorkflow;

/** Every way a job could log in to a registry or push an image, as readable messages. */
function registryWrites(jobName: string, job: Job): string[] {
  const writes: string[] = [];
  const permissions = job.permissions;
  if (permissions === "write-all") {
    writes.push(`${jobName}: has every write permission`);
  } else if (typeof permissions === "object" && permissions.packages === "write") {
    writes.push(`${jobName}: can write packages`);
  }
  for (const step of job.steps ?? []) {
    const label = step.name ?? step.uses ?? step.run ?? "a step";
    if (step.uses?.startsWith("docker/login-action@")) {
      writes.push(`${jobName}: ${label} logs in to a registry`);
    }
    const push = step.with?.push;
    if (push === true || push === "true" || (typeof push === "string" && push.includes("${{"))) {
      writes.push(`${jobName}: ${label} can push an image`);
    }
    const outputs = String(step.with?.outputs ?? "");
    if (outputs.includes("push=true") || outputs.includes("type=registry")) {
      writes.push(`${jobName}: ${label} pushes an image through its outputs`);
    }
    const command = step.run ?? "";
    for (const pushCommand of [
      "docker login",
      "docker push",
      "--push",
      "imagetools create",
      "oras push",
    ]) {
      if (command.includes(pushCommand)) {
        writes.push(`${jobName}: ${label} runs \`${pushCommand}\``);
      }
    }
  }
  return writes;
}

function stepsOf(jobName: string): Step[] {
  return dockerWorkflow.jobs[jobName]?.steps ?? [];
}

function stepUsing(jobName: string, action: string): Step | undefined {
  return stepsOf(jobName).find((step) => step.uses?.startsWith(`${action}@`));
}

describe("docker.yml", () => {
  test("SV-02.1 only the release jobs log in to a registry or push an image", () => {
    const writes = Object.entries(dockerWorkflow.jobs)
      .filter(([jobName]) => !isReleaseJob(jobName))
      .flatMap(([jobName, job]) => registryWrites(jobName, job));
    expect(writes).toEqual([]);
    const workflowPermissions = dockerWorkflow.permissions;
    expect(workflowPermissions).toEqual({ contents: "read" });
  });

  test("SV-02.1 the registry check finds a login, a push and a write permission", () => {
    const pushingJob: Job = {
      permissions: { contents: "read", packages: "write" },
      steps: [
        { name: "Log in", uses: "docker/login-action@0123456789abcdef" },
        { name: "Build", uses: "docker/build-push-action@0123456789abcdef", with: { push: true } },
        {
          name: "Build by output",
          uses: "docker/build-push-action@0123456789abcdef",
          with: { outputs: "type=image,push=true" },
        },
        { name: "Push", run: "docker push ghcr.io/shibbirweb/dbtablesketch:beta" },
        { name: "Manifest", run: "docker buildx imagetools create --tag example" },
      ],
    };
    expect(registryWrites("pushing", pushingJob)).toEqual([
      "pushing: can write packages",
      "pushing: Log in logs in to a registry",
      "pushing: Build can push an image",
      "pushing: Build by output pushes an image through its outputs",
      "pushing: Push runs `docker push`",
      "pushing: Manifest runs `imagetools create`",
    ]);
    expect(
      registryWrites("conditional", {
        steps: [{ name: "Build", with: { push: "${{ inputs.dry_run != true }}" } }],
      }),
    ).toEqual(["conditional: Build can push an image"]);
  });

  test("SV-02.1 pull requests and pushes to develop build the linux/amd64 image without pushing", () => {
    expect(Object.keys(dockerWorkflow.on)).toEqual(
      expect.arrayContaining(["pull_request", "push"]),
    );
    const pushTrigger = dockerWorkflow.on.push as { branches?: string[] };
    expect(pushTrigger.branches).toContain("develop");

    const build = stepUsing("image", "docker/build-push-action");
    expect(build?.if).toBe("needs.changes.outputs.docker == 'true'");
    expect(build?.with).toMatchObject({
      context: ".",
      file: "Dockerfile",
      platforms: "linux/amd64",
      push: false,
      load: true,
    });
    expect(String(build?.with?.["build-args"])).toContain(
      "REVISION=${{ steps.build_info.outputs.revision }}",
    );
  });

  test("SV-02.3 SV-02.4 SV-02.5 SV-02.8 the image job checks the built image and runs it", () => {
    const runs = stepsOf("image").map((step) => step.run ?? "");
    const configurationCheck = runs.find(
      (run) =>
        run.startsWith("bun scripts/ci/docker-image-checks.ts dbtablesketch:check") &&
        run.includes("--revision"),
    );
    expect(configurationCheck).toBeDefined();
    expect(runs).toContain("bun scripts/ci/docker-image-checks.ts dbtablesketch:check --run");
  });

  test("SV-02.9 the docker image job checks the image's size", () => {
    const steps = stepsOf("image");
    const sizeCheck = steps.find((step) =>
      (step.run ?? "").includes("bun scripts/ci/docker-image-size.ts dbtablesketch:check"),
    );
    expect(sizeCheck).toBeDefined();
    expect(sizeCheck?.name).toBe("Check the image's size against its budget");
    expect(sizeCheck?.if).toBe("needs.changes.outputs.docker == 'true'");
    const buildIndex = steps.findIndex((step) =>
      step.uses?.startsWith("docker/build-push-action@"),
    );
    expect(buildIndex).toBeGreaterThanOrEqual(0);
    expect(steps.indexOf(sizeCheck as Step)).toBeGreaterThan(buildIndex);
  });

  test("SV-02.6 the docker image job runs the smoke spec against the image started with only a port and a volume", () => {
    const steps = stepsOf("image");
    const startStep = steps.find((step) => (step.run ?? "").includes("docker run -d"));
    expect(startStep?.name).toBe("Start the image for the smoke spec");
    expect(startStep?.if).toBe("needs.changes.outputs.docker == 'true'");
    const runLine =
      (startStep?.run ?? "").split("\n").find((line) => line.includes("docker run -d")) ?? "";
    expect(runLine).toContain(" -p 8080:8080 ");
    expect(runLine.match(/ -v [\w.-]+:\/data /g)).toHaveLength(1);
    expect(runLine).not.toMatch(/ (-e|--env|--env-file)[ =]/);
    expect(runLine.trim()).toEndWith(" dbtablesketch:check");
    // It waits until the image reports healthy before the spec visits it.
    expect(startStep?.run).toContain("{{.State.Health.Status}}");

    const smokeStep = steps.find((step) => step.run === "bun run test:docker-smoke");
    expect(smokeStep?.name).toBe("Playwright smoke spec against the image");
    expect(smokeStep?.if).toBe("needs.changes.outputs.docker == 'true'");
    expect(steps.indexOf(smokeStep as Step)).toBeGreaterThan(steps.indexOf(startStep as Step));
    const runCheckIndex = steps.findIndex(
      (step) => step.run === "bun scripts/ci/docker-image-checks.ts dbtablesketch:check --run",
    );
    expect(steps.indexOf(startStep as Step)).toBeGreaterThan(runCheckIndex);

    const removeStep = steps.find((step) => step.name === "Remove the smoke container");
    expect(removeStep?.if).toBe("always() && needs.changes.outputs.docker == 'true'");
  });

  test("the image job is a no-op when the image's sources did not change", () => {
    const steps = stepsOf("image");
    const noOps = steps.filter((step) => step.if === "needs.changes.outputs.docker != 'true'");
    expect(noOps).toHaveLength(1);
    expect(noOps[0]?.run).toStartWith("echo ");
    for (const step of steps.filter((step) => step !== noOps[0])) {
      expect(step.if ?? "").toContain("needs.changes.outputs.docker == 'true'");
    }
  });

  test("SV-02.1 the release jobs log in and push only for a release that is not a dry run", () => {
    const releaseJobs = Object.entries(dockerWorkflow.jobs).filter(([jobName]) =>
      isReleaseJob(jobName),
    );
    expect(releaseJobs.map(([jobName]) => jobName)).toEqual(["release", "release-manifest"]);
    for (const [jobName, job] of releaseJobs) {
      // DR-05.5: the manifest job also attests the image it makes.
      const attestationPermissions: Record<string, string> =
        jobName === "release-manifest" ? { "id-token": "write", attestations: "write" } : {};
      expect(job.permissions, jobName).toEqual({
        contents: "read",
        packages: "write",
        ...attestationPermissions,
      });
      const writingSteps = (job.steps ?? []).filter(
        (step) => registryWrites(jobName, { steps: [step] }).length > 0,
      );
      expect(writingSteps.length, jobName).toBeGreaterThan(0);
      for (const step of writingSteps) {
        expect(step.if ?? "", step.name ?? step.uses).toContain(releaseCondition);
        expect(step.if ?? "", step.name ?? step.uses).toContain(publishCondition);
      }
    }
    for (const login of [
      stepUsing("release", "docker/login-action"),
      stepUsing("release-manifest", "docker/login-action"),
    ]) {
      expect(login?.with).toEqual({
        registry: "ghcr.io",
        username: "${{ github.actor }}",
        password: "${{ secrets.GITHUB_TOKEN }}",
      });
    }
  });

  test("SV-02.1 SV-02.7 the changes job plans the release jobs with the tags script", () => {
    const runs = stepsOf("changes").map((step) => step.run ?? "");
    expect(runs).toContain("bun scripts/release/docker-tags.ts plan");
    const callTrigger = dockerWorkflow.on.workflow_call as {
      inputs?: Record<string, WorkflowCallInput>;
    };
    expect(Object.keys(callTrigger.inputs ?? {}).sort()).toEqual([
      "channel",
      "dry_run",
      "revision",
      "version",
    ]);
    expect(callTrigger.inputs?.dry_run).toMatchObject({ type: "boolean", default: true });
    expect(Object.keys(dockerWorkflow.on)).toContain("workflow_dispatch");
  });

  test("SV-02.7 each architecture builds, checks and runs its image on a runner of its own", () => {
    const release = dockerWorkflow.jobs.release;
    expect(release?.["runs-on"]).toBe("${{ matrix.runner }}");
    expect(release?.strategy?.matrix?.include).toEqual([
      { platform: "linux/amd64", architecture: "amd64", runner: "ubuntu-24.04" },
      { platform: "linux/arm64", architecture: "arm64", runner: "ubuntu-24.04-arm" },
    ]);
    const build = stepsOf("release").find(
      (step) => step.uses?.startsWith("docker/build-push-action@") && step.with?.load === true,
    );
    expect(build?.with).toMatchObject({
      platforms: "${{ matrix.platform }}",
      push: false,
      tags: "dbtablesketch:release",
    });
    const buildArguments = String(build?.with?.["build-args"]);
    for (const buildArgument of [
      "VERSION=${{ needs.changes.outputs.release_version }}",
      "REVISION=${{ needs.changes.outputs.release_revision }}",
      "APP_CHANNEL=${{ needs.changes.outputs.release_channel }}",
    ]) {
      expect(buildArguments).toContain(buildArgument);
    }
    const runs = stepsOf("release").map((step) => step.run ?? "");
    expect(
      runs.some(
        (run) =>
          run.startsWith("bun scripts/ci/docker-image-checks.ts dbtablesketch:release --version") &&
          run.includes("--revision"),
      ),
    ).toBe(true);
    expect(runs).toContain("bun scripts/ci/docker-image-checks.ts dbtablesketch:release --run");
  });

  test("SV-02.2 SV-02.7 the manifest job tags one list for both architectures with the script's tags", () => {
    expect(dockerWorkflow.jobs["release-manifest"]?.needs).toEqual(["changes", "release"]);
    const runs = stepsOf("release-manifest").map((step) => step.run ?? "");
    const create = runs.find((run) => run.includes("docker buildx imagetools create"));
    expect(create).toContain("bun scripts/release/docker-tags.ts tags");
    expect(runs.some((run) => run.includes("linux/amd64 linux/arm64"))).toBe(true);
  });

  test("the release jobs are no-ops when there is no release and no change to its files", () => {
    for (const jobName of ["release", "release-manifest"]) {
      const steps = stepsOf(jobName);
      const noOps = steps.filter((step) => step.if === "needs.changes.outputs.release != 'true'");
      expect(noOps, jobName).toHaveLength(1);
      expect(noOps[0]?.run).toStartWith("echo ");
      for (const step of steps.filter((step) => step !== noOps[0])) {
        expect(step.if ?? "", step.name ?? step.uses).toContain(releaseCondition);
      }
    }
  });

  test("job names do not clash with the other workflows' checks", () => {
    const jobNames = Object.fromEntries(
      Object.entries(dockerWorkflow.jobs).map(([jobName, job]) => [jobName, job.name]),
    );
    expect(jobNames).toEqual({
      changes: "docker changes",
      image: "docker image",
      release: "docker release (${{ matrix.platform }})",
      "release-manifest": "docker release manifest",
      passed: "docker passed",
    });
  });
});
