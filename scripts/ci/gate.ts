// The `passed` gate: fails unless every job it waits for succeeded or was skipped. It is the
// one check that sums up a workflow run.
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

/** The macOS Rust job, which runs its tests only on main and is never a required check. */
export const macosCheckName = "rust (macos-latest)";

if (import.meta.main) {
  const needs = JSON.parse(process.env.NEEDS_JSON ?? "{}") as NeedsContext;
  const failed = failedJobs(needs);
  if (failed.length > 0) {
    console.error(`Failed jobs:\n${failed.join("\n")}`);
    process.exit(1);
  }
  console.log(`All ${Object.keys(needs).length} jobs passed or were skipped.`);
}
