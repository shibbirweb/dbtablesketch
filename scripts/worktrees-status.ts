// The adviser's view of parallel work (AGENTS.md, Parallel work): every worktree with its branch,
// how far it is ahead of and behind develop, its uncommitted files, last commit, pull request and
// checks, and its progress file (read from the worktree's folder, so it shows work not yet
// committed).
//
//     bun scripts/worktrees-status.ts
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type WorktreeEntry = { path: string; head: string; branch: string | null };
export type CheckSummary = { passed: number; failed: number; pending: number };
export type ProgressSummary = { status: string; nextUp: string; lastUpdate: string };

/** Worktrees from `git worktree list --porcelain`. */
export function parseWorktreeList(porcelain: string): WorktreeEntry[] {
  return porcelain
    .split("\n\n")
    .map((block) => block.trim())
    .filter((block) => block.startsWith("worktree "))
    .map((block) => {
      const lines = block.split("\n");
      const valueOf = (key: string) =>
        lines.find((line) => line.startsWith(`${key} `))?.slice(key.length + 1) ?? "";
      const branch = valueOf("branch").replace(/^refs\/heads\//, "");
      return {
        path: valueOf("worktree"),
        head: valueOf("HEAD"),
        branch: branch === "" ? null : branch,
      };
    });
}

/** Passed, failed and still running checks from a pull request's status check rollup. */
export function summarizeChecks(
  rollup: { status?: string; conclusion?: string | null }[],
): CheckSummary {
  const summary: CheckSummary = { passed: 0, failed: 0, pending: 0 };
  for (const check of rollup) {
    if (check.status !== "COMPLETED") {
      summary.pending++;
    } else if (["SUCCESS", "SKIPPED", "NEUTRAL"].includes(check.conclusion ?? "")) {
      summary.passed++;
    } else {
      summary.failed++;
    }
  }
  return summary;
}

/** The Status row, the first Next up item and the last update log line of a progress file. */
export function summarizeProgress(markdown: string): ProgressSummary {
  const status = /^\| \*\*Status\*\* \| (.+?) \|$/m.exec(markdown)?.[1]?.trim() ?? "unknown";
  const nextUpSection = markdown.split(/^## Next up$/m)[1]?.split(/^## /m)[0] ?? "";
  const nextUp = /^1\. (.+)$/m.exec(nextUpSection)?.[1]?.trim() ?? "none";
  const logSection = markdown.split(/^## Update log$/m)[1] ?? "";
  const logLines = logSection.split("\n").filter((line) => line.startsWith("- "));
  const lastUpdate = logLines.at(-1)?.slice(2).trim() ?? "none";
  return { status, nextUp, lastUpdate };
}

function run(command: string, commandArguments: string[], workingFolder?: string): string {
  const result = spawnSync(command, commandArguments, { cwd: workingFolder, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : "";
}

function progressFiles(worktreePath: string): string[] {
  const folder = join(worktreePath, "docs", "plans", "progress");
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder)
    .filter((name) => name.endsWith(".md") && name !== "README.md")
    .map((name) => join(folder, name));
}

if (import.meta.main) {
  run("git", ["fetch", "--quiet"]);
  const worktrees = parseWorktreeList(run("git", ["worktree", "list", "--porcelain"]));
  // The first entry is always the main folder: the adviser's, whatever it has checked out.
  for (const [index, worktree] of worktrees.entries()) {
    const branch = worktree.branch ?? "(detached)";
    console.log(`\n${branch}  ${worktree.path}`);
    if (index === 0) {
      console.log("  the adviser's folder");
      continue;
    }
    if (worktree.branch === null) {
      console.log("  detached: no branch to report");
      continue;
    }
    const counts = run("git", [
      "rev-list",
      "--left-right",
      "--count",
      `origin/develop...${worktree.branch}`,
    ]).split(/\s+/);
    const uncommitted = run("git", ["status", "--porcelain"], worktree.path)
      .split("\n")
      .filter((line) => line !== "").length;
    console.log(
      `  ahead of develop ${counts[1] ?? "?"}, behind ${counts[0] ?? "?"}, uncommitted files ${uncommitted}`,
    );
    console.log(
      `  last commit: ${run("git", ["log", "-1", "--format=%h %s (%cr)", worktree.branch])}`,
    );
    const pullRequest = JSON.parse(
      run("gh", [
        "pr",
        "list",
        "--head",
        worktree.branch,
        "--state",
        "all",
        "--limit",
        "1",
        "--json",
        "number,state,title,statusCheckRollup",
      ]) || "[]",
    ) as {
      number: number;
      state: string;
      title: string;
      statusCheckRollup: { status?: string; conclusion?: string | null }[];
    }[];
    const latest = pullRequest[0];
    if (latest) {
      const checks = summarizeChecks(latest.statusCheckRollup);
      console.log(`  pull request #${latest.number} ${latest.state}: ${latest.title}`);
      console.log(
        `  checks: ${checks.passed} passed, ${checks.failed} failed, ${checks.pending} running`,
      );
    } else {
      console.log("  pull request: none yet");
    }
    const files = progressFiles(worktree.path);
    if (files.length === 0) {
      console.log("  progress file: none yet");
    }
    for (const file of files) {
      const progress = summarizeProgress(readFileSync(file, "utf8"));
      console.log(`  progress (${file.slice(worktree.path.length + 1)}): ${progress.status}`);
      console.log(`    next: ${progress.nextUp}`);
      console.log(`    last update: ${progress.lastUpdate}`);
    }
  }
}
