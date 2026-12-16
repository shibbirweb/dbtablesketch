// The Docker workflow builds and tests the server image on every pull request and push to
// develop, and only its release job may log in to a registry or push an image (SV-02.1).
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
type Job = { name?: string; permissions?: Record<string, string> | string; steps?: Step[] };
type DockerWorkflow = {
  on: Record<string, unknown>;
  permissions?: Record<string, string> | string;
  jobs: Record<string, Job>;
};

/** The one job allowed to log in and push (part 5 adds it, for published releases). */
const releaseJobName = "release";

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
  test("SV-02.1 only the release job logs in to a registry or pushes an image", () => {
    const writes = Object.entries(dockerWorkflow.jobs)
      .filter(([jobName]) => jobName !== releaseJobName)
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

  test("the image job is a no-op when the image's sources did not change", () => {
    const steps = stepsOf("image");
    const noOps = steps.filter((step) => step.if === "needs.changes.outputs.docker != 'true'");
    expect(noOps).toHaveLength(1);
    expect(noOps[0]?.run).toStartWith("echo ");
    for (const step of steps.filter((step) => step !== noOps[0])) {
      expect(step.if ?? "").toContain("needs.changes.outputs.docker == 'true'");
    }
  });

  test("job names do not clash with the other workflows' checks", () => {
    for (const [jobName, job] of Object.entries(dockerWorkflow.jobs)) {
      expect(job.name, jobName).toBe(`docker ${jobName}`);
    }
  });
});
