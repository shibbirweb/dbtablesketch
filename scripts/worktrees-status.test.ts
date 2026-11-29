import { describe, expect, test } from "bun:test";

import { parseWorktreeList, summarizeChecks, summarizeProgress } from "./worktrees-status";

describe("worktrees-status", () => {
  test("reads every worktree, its head and its branch", () => {
    const porcelain = [
      "worktree /repository",
      "HEAD 1111111",
      "branch refs/heads/develop",
      "",
      "worktree /repository/worktrees/app-design",
      "HEAD 2222222",
      "branch refs/heads/feat/app-design",
      "",
      "worktree /repository/worktrees/check",
      "HEAD 3333333",
      "detached",
      "",
    ].join("\n");
    expect(parseWorktreeList(porcelain)).toEqual([
      { path: "/repository", head: "1111111", branch: "develop" },
      { path: "/repository/worktrees/app-design", head: "2222222", branch: "feat/app-design" },
      { path: "/repository/worktrees/check", head: "3333333", branch: null },
    ]);
  });

  test("counts passed, failed and running checks", () => {
    expect(
      summarizeChecks([
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SKIPPED" },
        { status: "COMPLETED", conclusion: "FAILURE" },
        { status: "IN_PROGRESS", conclusion: null },
      ]),
    ).toEqual({ passed: 2, failed: 1, pending: 1 });
  });

  test("summarizes a progress file in the documented format", () => {
    const markdown = [
      "# File format (CR-06, #255)",
      "",
      "| | |",
      "| --- | --- |",
      "| **Status** | in review |",
      "",
      "## Next up",
      "",
      "1. Tick CR-06.1 once CI is green.",
      "2. Something later.",
      "",
      "## Update log",
      "",
      "- 2026-11-30: added the JSON Schema.",
      "- 2026-11-30: upgrade steps for version 0.",
    ].join("\n");
    expect(summarizeProgress(markdown)).toEqual({
      status: "in review",
      nextUp: "Tick CR-06.1 once CI is green.",
      lastUpdate: "2026-11-30: upgrade steps for version 0.",
    });
    expect(summarizeProgress("# Empty")).toEqual({
      status: "unknown",
      nextUp: "none",
      lastUpdate: "none",
    });
  });
});
