// The website workflow builds and tests the site on every pull request, and deploys only from
// develop (12-phase-0.md, W9).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Step = { if?: string; uses?: string; run?: string; "working-directory"?: string };
type Job = {
  name?: string;
  environment?: { name?: string };
  permissions?: Record<string, string>;
  steps?: Step[];
};
type WebsiteWorkflow = { on: Record<string, unknown>; jobs: Record<string, Job> };

const websiteWorkflow = Bun.YAML.parse(
  readFileSync(join(import.meta.dir, "..", "..", ".github", "workflows", "website.yml"), "utf8"),
) as WebsiteWorkflow;

function stepsOf(jobName: string): Step[] {
  return websiteWorkflow.jobs[jobName]?.steps ?? [];
}

function stepUsing(jobName: string, action: string): Step | undefined {
  return stepsOf(jobName).find((step) => step.uses?.startsWith(`${action}@`));
}

describe("website.yml", () => {
  test("WS-01.2 pull requests build and test the site without deploying", () => {
    expect(Object.keys(websiteWorkflow.on)).toEqual(
      expect.arrayContaining(["pull_request", "push", "workflow_dispatch"]),
    );
    const testStep = stepsOf("build").find((step) => step.run === "bun run test:e2e");
    expect(testStep?.["working-directory"]).toBe("website");
    expect(testStep?.if).toBe("needs.changes.outputs.website == 'true'");

    const deployDecision = stepsOf("changes").find((step) => step.run?.includes("is_deploy"));
    expect(deployDecision?.run).toContain('[ "$EVENT_NAME" != "pull_request" ]');
    expect(deployDecision?.run).toContain('[ "$GIT_REF" = "refs/heads/develop" ]');

    const deployOnly = "needs.changes.outputs.is_deploy == 'true'";
    expect(stepUsing("build", "actions/upload-pages-artifact")?.if).toStartWith(deployOnly);
    expect(stepUsing("deploy", "actions/deploy-pages")?.if).toBe(deployOnly);
    expect(websiteWorkflow.jobs.deploy?.environment?.name).toBe(
      "${{ needs.changes.outputs.is_deploy == 'true' && 'github-pages' || '' }}",
    );
    const liveWork = stepsOf("live").filter((step) => step.uses || step.run?.startsWith("bun"));
    expect(liveWork.length).toBeGreaterThan(0);
    for (const step of liveWork) {
      expect(step.if ?? "").toContain(deployOnly);
    }
  });

  test("only the deploy job can write to Pages", () => {
    const jobsWithPages = Object.entries(websiteWorkflow.jobs)
      .filter(([, job]) => job.permissions?.pages === "write")
      .map(([jobName]) => jobName);
    expect(jobsWithPages).toEqual(["deploy"]);
  });

  test("job names do not clash with the CI workflow's checks", () => {
    for (const [jobName, job] of Object.entries(websiteWorkflow.jobs)) {
      expect(job.name, jobName).toBe(`website ${jobName}`);
    }
  });
});
