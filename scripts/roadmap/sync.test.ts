import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { FakeGh } from "./fake-gh";
import { buildRoadmap, type RoadmapIssue } from "./plan";
import { runSync } from "./sync";

function setup(issues: RoadmapIssue[] = buildRoadmap()) {
  const folder = mkdtempSync(join(tmpdir(), "roadmap-sync-test-"));
  const fake = new FakeGh();
  const sync = (dryRun = false, list = issues) =>
    runSync({
      gh: fake.run,
      statePath: join(folder, "state.json"),
      projectPath: join(folder, "project.json"),
      dryRun,
      pauseMilliseconds: 0,
      issues: list,
      log: () => {},
    });
  return { fake, sync, issues };
}

describe("sync against a fake gh", () => {
  test("DR-07.3 running the sync twice in a row changes nothing the second time", () => {
    const { fake, sync, issues } = setup();
    const first = sync();
    expect(first.created).toBe(issues.length);
    expect(fake.issues).toHaveLength(issues.length);
    expect(fake.changes.length).toBeGreaterThan(issues.length);

    fake.changes = [];
    const second = sync();
    expect(second).toEqual({ created: 0, updated: 0, total: issues.length, orphans: [] });
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.3 the first run sets up labels, milestones, the board and every field", () => {
    const { fake, sync, issues } = setup();
    sync();
    expect(fake.labels.length).toBeGreaterThanOrEqual(20);
    expect(fake.milestones.length).toBeGreaterThanOrEqual(7);
    expect(fake.project?.fields.map((field) => field.name)).toEqual([
      "Status",
      "Area",
      "Phase",
      "Target",
    ]);
    const issue = issues[0]!;
    expect(fake.fieldOf(1, "Status")).toBe("Todo");
    expect(fake.fieldOf(1, "Target")).toBe(issue.milestone);
  });

  test("DR-07.3 a changed issue is the only thing the next run updates", () => {
    const { fake, sync, issues } = setup();
    sync();
    fake.changes = [];
    const changed = issues.map((issue, index) =>
      index === 4 ? { ...issue, body: `${issue.body}\nMore.` } : issue,
    );
    const summary = sync(false, changed);
    expect(summary.updated).toBe(1);
    expect(fake.changes).toEqual(["issue edit #5"]);
  });

  test("a phase change keeps a Status someone set by hand", () => {
    const { fake, sync, issues } = setup();
    sync();
    fake.setFieldByHand(3, "Status", "Done");
    const moved = issues.map((issue, index) =>
      index === 2
        ? {
            ...issue,
            phase: "Phase 2",
            milestone: "0.3.0: Sharing, history, formats and code mode",
          }
        : issue,
    );
    sync(false, moved);
    expect(fake.fieldOf(3, "Phase")).toBe("Phase 2");
    expect(fake.fieldOf(3, "Status")).toBe("Done");
  });

  test("a dry run changes nothing", () => {
    const { fake, sync } = setup();
    sync(true);
    expect(fake.changes).toEqual([]);
    expect(fake.issues).toEqual([]);
  });
});
