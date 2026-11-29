import { describe, expect, test } from "bun:test";

import {
  boardStatusFor,
  buildRoadmap,
  parseFeatures,
  parseNotBuilding,
  parsePhases,
  type PlanDocs,
  readPlanDocs,
  roadmapProblems,
  shortName,
} from "./plan";

const scope = [
  "# 03 - Feature scope",
  "",
  "## Phase 1: editor",
  "",
  "- Canvas: CV-01, CV-07 to CV-09",
  "- Import: IM-02 to IM-04 for MySQL",
  "",
  "## Phase 2: more",
  "",
  "- Canvas: CV-01 again, CV-10; code mode CM-01",
  "",
  "## Not building",
  "",
  "- Billing (AC-03, AC-04)",
].join("\n");

const inventory = [
  "## 1. Canvas",
  "",
  "- CV-01 Infinite canvas: pan and zoom",
  "  across the whole page.",
  "- CV-07 Hover outline",
  "Not part of the item.",
  "- AC-03 Billing plans",
].join("\n");

const docs: PlanDocs = { inventory, codeMode: "- CM-01 Code mode editor", scope };

describe("parsing", () => {
  test("DR-07.2 feature items keep their indented continuation lines", () => {
    expect(parseFeatures(inventory, "02.md")).toEqual([
      {
        id: "CV-01",
        text: "Infinite canvas: pan and zoom across the whole page.",
        source: "02.md",
      },
      { id: "CV-07", text: "Hover outline", source: "02.md" },
      { id: "AC-03", text: "Billing plans", source: "02.md" },
    ]);
  });

  test("DR-07.2 phase ranges expand, and the first phase that names an ID wins", () => {
    const phases = parsePhases(scope);
    expect(["CV-07", "CV-08", "CV-09"].map((id) => phases.get(id))).toEqual([
      "Phase 1",
      "Phase 1",
      "Phase 1",
    ]);
    expect(phases.get("IM-03")).toBe("Phase 1");
    expect(phases.get("CV-01")).toBe("Phase 1");
    expect(phases.get("CV-10")).toBe("Phase 2");
    expect(phases.has("AC-03")).toBe(false);
  });

  test("DR-07.2 short titles stop at the first separator, drop a final period and are capitalized", () => {
    expect(shortName("Auto layout (Ctrl/Cmd+Shift+L): tight spacing")).toBe("Auto layout");
    expect(shortName("infinite canvas: pan and zoom")).toBe("Infinite canvas");
    expect(shortName("search tables and columns.")).toBe("Search tables and columns");
    const long = shortName("a".repeat(120));
    expect(long).toHaveLength(80);
    expect(long.endsWith("...")).toBe(true);
  });

  test("the Not building section lists its IDs", () => {
    expect([...parseNotBuilding(scope)]).toEqual(["AC-03", "AC-04"]);
  });
});

describe("roadmap check", () => {
  test("DR-07.1 the real plan docs build the roadmap without problems", () => {
    expect(roadmapProblems(readPlanDocs())).toEqual([]);
    expect(buildRoadmap().length).toBeGreaterThan(300);
  });

  test("DR-07.1 a feature listed twice fails", () => {
    const twice = { ...docs, codeMode: "- CV-07 Hover outline again" };
    expect(roadmapProblems(twice)).toContain(
      "CV-07 is listed twice (02-feature-inventory.md and 05-code-mode.md)",
    );
  });

  test("DR-07.1 an ID without an area fails", () => {
    const noArea = {
      ...docs,
      inventory: `${inventory}\n- ZZ-01 Something new`,
      scope: `${scope}\n`,
    };
    const problems = roadmapProblems({ ...noArea, scope: scope.replace("CV-10", "CV-10, ZZ-01") });
    expect(problems).toEqual(["ZZ-01 has no area in config.ts"]);
  });

  test("DR-07.1 a feature in no phase and not under Not building fails", () => {
    const unplanned = { ...docs, inventory: `${inventory}\n- TB-50 Unplanned table feature` };
    expect(roadmapProblems(unplanned)).toEqual([
      'TB-50 is in no phase of 03-feature-scope.md and not under "Not building"',
    ]);
  });

  test("DR-07.1 a feature under Not building is fine, and buildRoadmap refuses a broken plan", () => {
    expect(roadmapProblems(docs)).toEqual([]);
    const unplanned = { ...docs, inventory: `${inventory}\n- TB-50 Unplanned table feature` };
    expect(() => buildRoadmap(unplanned)).toThrow("do not make a valid roadmap");
  });
});

function acceptanceReadme(rows: [string, string][]): string {
  return [
    "| Feature | Name | Phase | Criteria | Status |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map(([id, status]) => `| [${id}](01.md#x) | Name | Phase 1 | 2 | ${status} |`),
  ].join("\n");
}

describe("board status", () => {
  test("DR-07.2 a feature's board Status comes from its acceptance status", () => {
    const withStatuses = {
      ...docs,
      acceptanceReadme: acceptanceReadme([
        ["CV-01", "In progress"],
        ["CV-07", "Accepted 2026-12-01"],
      ]),
    };
    const statuses = Object.fromEntries(
      buildRoadmap(withStatuses).map((issue) => [issue.key, issue.status]),
    );
    expect(statuses["CV-01"]).toBe("In Progress");
    expect(statuses["CV-07"]).toBe("Done");
    expect(statuses["CM-01"]).toBe("Todo");
    expect(statuses["PLAN-01"]).toBeNull();
  });

  test("DR-07.2 Dropped leaves the board Status alone, an unknown status has none", () => {
    expect(boardStatusFor("Not started")).toBe("Todo");
    expect(boardStatusFor("Dropped (merged into CV-02)")).toBeNull();
    expect(boardStatusFor("Paused")).toBeUndefined();
  });

  test("DR-07.1 an acceptance status with no board Status fails", () => {
    const paused = { ...docs, acceptanceReadme: acceptanceReadme([["CV-01", "Paused"]]) };
    expect(roadmapProblems(paused)).toEqual([
      'CV-01 has the acceptance status "Paused", which has no board Status',
    ]);
  });
});
