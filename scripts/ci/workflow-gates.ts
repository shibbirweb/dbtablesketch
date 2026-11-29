// Rules every workflow follows so required checks always report (docs/plans/08-releases.md):
// no path filters in the trigger, no job-level `if` except on the gate, and a `passed` gate
// that always runs and waits for every other job.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Job = { if?: unknown; needs?: string | string[]; [key: string]: unknown };
export type Workflow = { on?: unknown; jobs?: Record<string, Job> };

const filteredEvents = ["pull_request", "pull_request_target", "push"];

/** Every rule the workflow breaks, as readable messages. */
export function workflowProblems(name: string, workflow: Workflow): string[] {
  const problems: string[] = [];
  const triggers = typeof workflow.on === "object" && workflow.on !== null ? workflow.on : {};
  for (const event of filteredEvents) {
    const config = (triggers as Record<string, unknown>)[event];
    if (config && typeof config === "object" && ("paths" in config || "paths-ignore" in config)) {
      problems.push(`${name}: the ${event} trigger filters by path; use a changes job instead`);
    }
  }
  const jobs = workflow.jobs ?? {};
  const gate = jobs.passed;
  if (!gate) {
    problems.push(`${name}: no "passed" gate job`);
    return problems;
  }
  if (typeof gate.if !== "string" || !gate.if.includes("always()")) {
    problems.push(`${name}: the passed gate must run with if: always()`);
  }
  const waitsFor = new Set(Array.isArray(gate.needs) ? gate.needs : gate.needs ? [gate.needs] : []);
  for (const [jobName, job] of Object.entries(jobs)) {
    if (jobName === "passed") {
      continue;
    }
    if (!waitsFor.has(jobName)) {
      problems.push(`${name}: the passed gate does not wait for job "${jobName}"`);
    }
    if (job.if !== undefined) {
      problems.push(
        `${name}: job "${jobName}" has a job-level if, so it can be skipped; use step conditions`,
      );
    }
  }
  return problems;
}

/** Every workflow in a folder, parsed. */
export function readWorkflows(folder: string): [string, Workflow][] {
  return readdirSync(folder)
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => [file, Bun.YAML.parse(readFileSync(join(folder, file), "utf8")) as Workflow]);
}
