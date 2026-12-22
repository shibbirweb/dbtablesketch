// The `passed` gate: fails unless every job it waits for succeeded or was skipped. It is the
// one check that sums up a workflow run.
//
// One exception, on pull requests only: a macOS Rust job that GitHub never gave a runner. The job
// runs again on develop after the merge, where a missing runner fails the gate.
//
//     NEEDS_JSON='${{ toJSON(needs) }}' bun scripts/ci/gate.ts
export type NeedsContext = Record<string, { result: string }>;

const passingResults = new Set(["success", "skipped"]);

/** Jobs whose result fails the gate, with their result. */
export function failedJobs(needs: NeedsContext): string[] {
  return Object.entries(needs)
    .filter(([, job]) => !passingResults.has(job.result))
    .map(([name, job]) => `${name}: ${job.result}`);
}

export const macosJobId = "rust-macos";
export const macosCheckName = "rust (macos-latest)";

export type WorkflowJob = { name: string; conclusion: string | null; runner_id: number | null };

/** Whether the macOS job was cancelled before any runner took it. */
export function hadNoMacosRunner(jobs: WorkflowJob[]): boolean {
  const macosJob = jobs.find((job) => job.name === macosCheckName);
  return macosJob?.conclusion === "cancelled" && !macosJob.runner_id;
}

/**
 * The jobs without the macOS one when a pull request may merge without it. Whether a runner took
 * the job is read from the run's jobs: `needs` calls a job no runner took `abandoned` (seen on
 * 2026-12-22), a result GitHub does not document, while the job itself is `cancelled`.
 */
export function withoutMissingMacos(
  needs: NeedsContext,
  eventName: string | undefined,
  readJobs: () => WorkflowJob[],
): NeedsContext {
  const macosResult = needs[macosJobId]?.result;
  if (
    eventName !== "pull_request" ||
    macosResult === undefined ||
    passingResults.has(macosResult) ||
    !hadNoMacosRunner(readJobs())
  ) {
    return needs;
  }
  return Object.fromEntries(Object.entries(needs).filter(([name]) => name !== macosJobId));
}

/** The jobs of this workflow run, each at its latest attempt. */
function readWorkflowJobs(): WorkflowJob[] {
  const path = `repos/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}/jobs?filter=latest&per_page=100`;
  const answer = Bun.spawnSync(["gh", "api", path]);
  if (!answer.success) {
    throw new Error(`The run's jobs could not be read: ${answer.stderr.toString()}`);
  }
  return (JSON.parse(answer.stdout.toString()) as { jobs: WorkflowJob[] }).jobs;
}

if (import.meta.main) {
  const allNeeds = JSON.parse(process.env.NEEDS_JSON ?? "{}") as NeedsContext;
  const needs = withoutMissingMacos(allNeeds, process.env.GITHUB_EVENT_NAME, readWorkflowJobs);
  if (needs !== allNeeds) {
    console.log(
      `::warning::GitHub had no macOS runner for ${macosCheckName}; it runs on develop after the merge.`,
    );
  }
  const failed = failedJobs(needs);
  if (failed.length > 0) {
    console.error(`Failed jobs:\n${failed.join("\n")}`);
    process.exit(1);
  }
  console.log(`All ${Object.keys(needs).length} jobs passed or were skipped.`);
}
