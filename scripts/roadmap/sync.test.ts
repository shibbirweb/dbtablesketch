import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { FakeGh } from "./fake-gh";
import { buildRoadmap, type RoadmapIssue } from "./plan";
import { runSync } from "./sync";

/** The real plan with every feature not started, so ticking criteria never changes these tests. */
function notStartedRoadmap(): RoadmapIssue[] {
  return buildRoadmap().map((issue) =>
    issue.status === null ? issue : { ...issue, status: "Todo" },
  );
}

function setup(issues: RoadmapIssue[] = notStartedRoadmap()) {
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
    expect(second).toEqual({
      created: 0,
      updated: 0,
      total: issues.length,
      orphans: [],
      boardItemsChanged: 0,
      closedButNotDone: [],
    });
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

  test("DR-07.4 board Status follows the acceptance status, and the next run changes nothing", () => {
    const { fake, sync, issues } = setup();
    sync();
    expect(fake.fieldOf(1, "Status")).toBe(issues[0]?.status ?? "");
    fake.changes = [];
    const started = issues.map((issue, index) =>
      index === 0 ? { ...issue, status: "In Progress" } : issue,
    );
    expect(sync(false, started).boardItemsChanged).toBe(1);
    expect(fake.changes).toEqual(["item fields"]);
    expect(fake.fieldOf(1, "Status")).toBe("In Progress");

    fake.changes = [];
    expect(sync(false, started).boardItemsChanged).toBe(0);
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.4 a feature's Status set by hand is put back, a task keeps its own", () => {
    const { fake, sync, issues } = setup();
    sync();
    const taskNumber = issues.findIndex((issue) => issue.status === null) + 1;
    const task = issues[taskNumber - 1]!;
    const feature = issues[2]!;
    fake.setFieldByHand(3, "Status", "Done");
    fake.setFieldByHand(taskNumber, "Status", "Done");
    const moved = issues.map((issue) =>
      issue === task
        ? {
            ...issue,
            phase: "Phase 2",
            milestone: "0.3.0: Sharing, history, formats and code mode",
          }
        : issue,
    );
    sync(false, moved);
    expect(fake.fieldOf(3, "Status")).toBe(feature.status ?? "");
    expect(fake.fieldOf(taskNumber, "Phase")).toBe("Phase 2");
    expect(fake.fieldOf(taskNumber, "Status")).toBe("Done");

    fake.changes = [];
    sync(false, moved);
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.3 a missing field option is added without losing other values, then nothing changes", () => {
    const { fake, sync, issues } = setup();
    sync();
    const lastPhase = issues.at(-1)?.phase ?? "";
    const featureNumber = issues.findIndex((issue) => issue.phase === "Phase 4b") + 1;
    expect(featureNumber).toBeGreaterThan(0);
    const otherPhase = fake.fieldOf(1, "Phase");
    fake.removeOptionByHand("Phase", "Phase 4b");
    expect(fake.fieldOf(featureNumber, "Phase")).toBeUndefined();

    fake.changes = [];
    sync();
    expect(fake.changes[0]).toBe("field options Phase");
    expect(fake.fieldOf(featureNumber, "Phase")).toBe("Phase 4b");
    expect(fake.fieldOf(1, "Phase")).toBe(otherPhase);
    expect(fake.fieldOf(issues.length, "Phase")).toBe(lastPhase);

    fake.changes = [];
    sync();
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.3 a closed issue the plan does not mark Done is reported, never reopened", () => {
    const { fake, sync, issues } = setup();
    sync();
    fake.closeByHand(1);
    fake.changes = [];
    const summary = sync();
    expect(summary.closedButNotDone).toEqual([issues[0]!.key]);
    expect(fake.issues[0]?.isClosed).toBe(true);
    expect(fake.changes).toEqual([]);
  });

  test("a dry run changes nothing", () => {
    const { fake, sync, issues } = setup();
    sync(true);
    expect(fake.changes).toEqual([]);
    expect(fake.issues).toEqual([]);

    sync();
    fake.changes = [];
    const started = issues.map((issue, index) =>
      index === 0 ? { ...issue, status: "In Progress" } : issue,
    );
    expect(sync(true, started).boardItemsChanged).toBe(1);
    expect(fake.changes).toEqual([]);
  });
});
