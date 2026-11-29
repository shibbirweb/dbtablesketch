// Builds the list of roadmap issues from the plan docs: every feature ID in
// 02-feature-inventory.md and 05-code-mode.md, its phase from 03-feature-scope.md and its board
// Status from the acceptance status table, plus the task issues from config.ts. Pure: reads
// files, returns data, changes nothing.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parseReadmeStatus } from "../acceptance";
import {
  type Area,
  areas,
  boardStatusForAcceptance,
  docsBaseUrl,
  phaseMilestones,
  phaseNames,
  taskIssues,
} from "./config";

const plansFolder = join(import.meta.dir, "..", "..", "docs", "plans");

export type RoadmapIssue = {
  key: string;
  title: string;
  body: string;
  labels: string[];
  milestone: string;
  area: string;
  phase: string;
  /** The board Status the item should have; null leaves the Status as it is. */
  status: string | null;
};

type Feature = { id: string; text: string; source: string };

function readPlan(fileName: string): string {
  return readFileSync(join(plansFolder, fileName), "utf8");
}

/** `- XX-NN text` items, with their indented continuation lines. */
export function parseFeatures(markdown: string, source: string): Feature[] {
  const features: Feature[] = [];
  let current: Feature | null = null;
  for (const line of markdown.split("\n")) {
    const [, id, text] = /^- ([A-Z]{2}-\d{2}) (.*)$/.exec(line) ?? [];
    if (id && text !== undefined) {
      current = { id, text: text.trim(), source };
      features.push(current);
      continue;
    }
    if (current && /^ {2}\S/.test(line)) {
      current.text += ` ${line.trim()}`;
      continue;
    }
    current = null;
  }
  return features;
}

/** Feature ID -> first plan phase that names it (ranges like `CV-07 to CV-18` included). */
export function parsePhases(scopeMarkdown: string): Map<string, string> {
  const phases = new Map<string, string>();
  let phase: string | null = null;
  for (const line of scopeMarkdown.split("\n")) {
    const heading = /^## (Phase \w+)/.exec(line)?.[1];
    if (heading !== undefined) {
      phase = phaseNames.includes(heading) ? heading : null;
      continue;
    }
    if (/^## /.test(line)) {
      phase = null;
      continue;
    }
    if (!phase) {
      continue;
    }
    const seen = new Set<string>();
    for (const [, prefix, first, last] of line.matchAll(
      /([A-Z]{2})-(\d{2}) to (?:[A-Z]{2}-)?(\d{2})/g,
    )) {
      for (let number = Number(first); number <= Number(last); number += 1) {
        seen.add(`${prefix}-${String(number).padStart(2, "0")}`);
      }
    }
    for (const [, single] of line.matchAll(/\b([A-Z]{2}-\d{2})\b/g)) {
      if (single) {
        seen.add(single);
      }
    }
    for (const id of seen) {
      if (!phases.has(id)) {
        phases.set(id, phase);
      }
    }
  }
  return phases;
}

export function areaFor(id: string): Area {
  const prefix = id.slice(0, 2);
  const area = areas.find((candidate) => candidate.prefixes.includes(prefix));
  if (!area) {
    throw new Error(`No area for ${id}`);
  }
  return area;
}

/** A short title from the feature text: up to the first ": ", "; " or " (". */
export function shortName(text: string): string {
  let name = (text.split(/: |; | \(/)[0] ?? "").replace(/\.$/, "").trim();
  if (name.length > 80) {
    name = `${name.slice(0, 77).trimEnd()}...`;
  }
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export type AcceptanceEntry = { file: string; anchor: string; criteria: string[] };

/** Feature ID -> its acceptance section (file, heading anchor, criteria lines). */
export function parseAcceptance(): Map<string, AcceptanceEntry> {
  const folder = join(plansFolder, "acceptance");
  const entries = new Map<string, AcceptanceEntry>();
  for (const file of readdirSync(folder)
    .filter((name) => /^\d\d-.*\.md$/.test(name))
    .sort()) {
    let current: AcceptanceEntry | null = null;
    for (const line of readFileSync(join(folder, file), "utf8").split("\n")) {
      const featureId = /^## ([A-Z]{2}-\d{2}) (.+)$/.exec(line)?.[1];
      if (featureId !== undefined) {
        const anchor = line
          .slice(3)
          .toLowerCase()
          .replace(/[^a-z0-9 -]/g, "")
          .trim()
          .replaceAll(" ", "-");
        current = { file, anchor, criteria: [] };
        entries.set(featureId, current);
        continue;
      }
      if (current && /^- \[[ x]\] [A-Z]{2}-\d{2}\.\d+ /.test(line)) {
        current.criteria.push(line);
      }
    }
  }
  return entries;
}

const acceptance = parseAcceptance();

function featureBody(feature: Feature, phase: string, milestone: string): string {
  const docUrl = `${docsBaseUrl}/${feature.source}`;
  const entry = acceptance.get(feature.id);
  const criteriaLines = entry
    ? [
        `**Acceptance criteria** ([${entry.file}](${docsBaseUrl}/acceptance/${entry.file}#${entry.anchor})):`,
        "",
        ...entry.criteria,
        "",
        `Tests that prove a criterion name it (\`${feature.id}.1\`).`,
      ]
    : [
        "**Acceptance criteria:** written in [docs/plans/acceptance/](" +
          `${docsBaseUrl}/acceptance/README.md) before this feature's phase starts. ` +
          `Tests that prove a criterion name it (\`${feature.id}.1\`).`,
      ];
  return [
    `**Feature ID:** \`${feature.id}\``,
    "",
    feature.text,
    "",
    `**Phase:** ${phase} (milestone: ${milestone})`,
    "",
    "**Plan:**",
    `- Feature list: [${feature.source}](${docUrl})`,
    `- Phases: [03-feature-scope.md](${docsBaseUrl}/03-feature-scope.md)`,
    "",
    ...criteriaLines,
    "",
    "<!-- roadmap: managed by scripts/roadmap/sync.ts; edit the plan docs, not this text -->",
  ].join("\n");
}

function milestoneFor(phase: string): string {
  const milestone = phaseMilestones[phase];
  if (!milestone) {
    throw new Error(`No milestone for ${phase} in config.ts`);
  }
  return milestone;
}

/**
 * The plan docs the roadmap is built from. Without the acceptance README every feature is
 * Not started.
 */
export type PlanDocs = {
  inventory: string;
  codeMode: string;
  scope: string;
  acceptanceReadme?: string;
};

export function readPlanDocs(): PlanDocs {
  return {
    inventory: readPlan("02-feature-inventory.md"),
    codeMode: readPlan("05-code-mode.md"),
    scope: readPlan("03-feature-scope.md"),
    acceptanceReadme: readPlan(join("acceptance", "README.md")),
  };
}

/** Feature ID -> its acceptance status from the README's status table. */
function acceptanceStatuses(docs: PlanDocs): Map<string, string> {
  const rows = parseReadmeStatus(docs.acceptanceReadme ?? "").rows;
  return new Map(rows.map((row) => [row.id, row.status]));
}

/** The board Status for an acceptance status, or undefined when the status is unknown. */
export function boardStatusFor(acceptanceStatus: string): string | null | undefined {
  const known = Object.keys(boardStatusForAcceptance).find((status) =>
    acceptanceStatus.startsWith(status),
  );
  return known === undefined ? undefined : boardStatusForAcceptance[known];
}

function featuresOf(docs: PlanDocs): Feature[] {
  return [
    ...parseFeatures(docs.inventory, "02-feature-inventory.md"),
    ...parseFeatures(docs.codeMode, "05-code-mode.md"),
  ];
}

/** Feature IDs listed under "## Not building" in the scope doc. */
export function parseNotBuilding(scopeMarkdown: string): Set<string> {
  const start = scopeMarkdown.search(/^## Not building/m);
  if (start < 0) {
    return new Set();
  }
  const rest = scopeMarkdown.slice(start).split("\n").slice(1).join("\n");
  const next = rest.search(/^## /m);
  const section = next < 0 ? rest : rest.slice(0, next);
  return new Set([...section.matchAll(/\b([A-Z]{2}-\d{2})\b/g)].map(([, id]) => id ?? ""));
}

/**
 * Problems that would make the roadmap wrong (DR-07.1): a feature ID used twice, an ID whose
 * prefix has no area, a feature in no phase that is not listed under "Not building", or a
 * task key that clashes with a feature.
 */
export function roadmapProblems(docs: PlanDocs): string[] {
  const problems: string[] = [];
  const features = featuresOf(docs);
  const phases = parsePhases(docs.scope);
  const notBuilding = parseNotBuilding(docs.scope);
  const seen = new Map<string, string>();
  for (const feature of features) {
    const earlier = seen.get(feature.id);
    if (earlier) {
      problems.push(`${feature.id} is listed twice (${earlier} and ${feature.source})`);
    }
    seen.set(feature.id, feature.source);
    if (!areas.some((area) => area.prefixes.includes(feature.id.slice(0, 2)))) {
      problems.push(`${feature.id} has no area in config.ts`);
    }
    if (!phases.has(feature.id) && !notBuilding.has(feature.id)) {
      problems.push(
        `${feature.id} is in no phase of 03-feature-scope.md and not under "Not building"`,
      );
    }
  }
  for (const task of taskIssues) {
    if (seen.has(task.key)) {
      problems.push(`task key ${task.key} clashes with a feature ID`);
    }
  }
  for (const [id, status] of acceptanceStatuses(docs)) {
    if (boardStatusFor(status) === undefined) {
      problems.push(`${id} has the acceptance status "${status}", which has no board Status`);
    }
  }
  return problems;
}

export function buildRoadmap(docs: PlanDocs = readPlanDocs()): RoadmapIssue[] {
  const problems = roadmapProblems(docs);
  if (problems.length > 0) {
    throw new Error(`The plan docs do not make a valid roadmap:\n${problems.join("\n")}`);
  }
  const features = featuresOf(docs);
  const phases = parsePhases(docs.scope);
  const statuses = acceptanceStatuses(docs);
  const issues: RoadmapIssue[] = [];
  for (const feature of features) {
    const phase = phases.get(feature.id);
    if (!phase) {
      // Listed under "Not building" (for example AC-03, AC-04); roadmapProblems checked it.
      continue;
    }
    const area = areaFor(feature.id);
    const milestone = milestoneFor(phase);
    issues.push({
      key: feature.id,
      title: `${area.name}: ${shortName(feature.text)} (${feature.id})`,
      body: featureBody(feature, phase, milestone),
      labels: ["feature", area.label],
      milestone,
      area: area.name,
      phase,
      status: boardStatusFor(statuses.get(feature.id) ?? "Not started") ?? null,
    });
  }
  for (const task of taskIssues) {
    const areaLabel = task.labels.find((label) => label.startsWith("area: "));
    const area = areas.find((candidate) => candidate.label === areaLabel);
    issues.push({
      key: task.key,
      title: task.title,
      body: `${task.body}\n\n<!-- roadmap: managed by scripts/roadmap/sync.ts -->`,
      labels: task.labels,
      milestone: milestoneFor(task.phase),
      area: area?.name ?? "",
      phase: task.phase,
      status: null,
    });
  }
  const keys = new Set<string>();
  for (const issue of issues) {
    if (keys.has(issue.key)) {
      throw new Error(`Duplicate roadmap key ${issue.key}`);
    }
    keys.add(issue.key);
  }
  return issues;
}

if (import.meta.main) {
  if (process.argv.includes("--check")) {
    const problems = roadmapProblems(readPlanDocs());
    if (problems.length > 0) {
      console.error(`Roadmap problems:\n${problems.join("\n")}`);
      process.exit(1);
    }
  }
  const issues = buildRoadmap();
  const byMilestone = new Map<string, number>();
  for (const issue of issues) {
    byMilestone.set(issue.milestone, (byMilestone.get(issue.milestone) ?? 0) + 1);
  }
  console.log(`${issues.length} roadmap issues`);
  for (const [milestone, count] of byMilestone) {
    console.log(`  ${milestone}: ${count}`);
  }
}
