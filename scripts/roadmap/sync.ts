// Syncs the roadmap to GitHub: labels, milestones, the project board and its fields, one issue
// per roadmap item (plan.ts), and each board item's Area, Phase, Target and Status. Safe to run
// again: issue numbers and project item ids are kept in roadmap-issue-numbers.json, the board
// is read once per run, and only what changed is updated.
//
//     bun scripts/roadmap/sync.ts            # sync everything
//     bun scripts/roadmap/sync.ts --dry-run  # print what would change
//
// Every GitHub call goes through one `gh` runner, so tests can replace it with a fake
// (fake-gh.ts) and prove that a second run changes nothing (DR-07.3).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  areas,
  boardStatusForAcceptance,
  milestones,
  phaseNames,
  projectOwner,
  projectTitle,
  repository,
  newItemStatus,
  typeLabels,
} from "./config";
import { buildRoadmap, type RoadmapIssue } from "./plan";

/** Runs `gh` with the given arguments and returns its standard output. */
export type GhRunner = (args: string[]) => string;

export type SyncOptions = {
  gh: GhRunner;
  statePath: string;
  projectPath: string;
  dryRun: boolean;
  pauseMilliseconds: number;
  issues: RoadmapIssue[];
  log: (line: string) => void;
};

export type SyncSummary = {
  created: number;
  updated: number;
  total: number;
  orphans: string[];
  /** Board items whose Area, Phase, Target or Status were set (or would be, in a dry run). */
  boardItemsChanged: number;
  /** Roadmap keys whose issue is closed although the plan does not say Done. */
  closedButNotDone: string[];
};

type IssueState = { number: number; itemId?: string; hash?: string };
type FieldInfo = { id: string; options: Record<string, string> };
type FieldOption = { id: string; name: string; color: string; description: string };
type FieldNode = { id: string; name: string; options: FieldOption[] };
type BoardItem = { id: string; content?: { number?: number }; [field: string]: unknown };
type ProjectInfo = {
  number: number;
  id: string;
  url: string;
  fields: Record<string, FieldInfo>;
};

/** The real runner: `gh` with retries, since GitHub's API sometimes refuses bursts. */
export function realGh(args: string[]): string {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const result = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (result.status === 0) {
      return result.stdout.trim();
    }
    console.error(`attempt ${attempt} failed: ${result.stderr.trim()}`);
    Bun.sleepSync(attempt * 15_000);
  }
  throw new Error(`gave up: gh ${args.slice(0, 3).join(" ")}`);
}

function readJson<T>(path: string, fallback: T): T {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : fallback;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function hashOf(...parts: string[]): string {
  return createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 16);
}

const fieldsQuery = `query($owner: String!, $number: Int!) {
  user(login: $owner) { projectV2(number: $number) { fields(first: 50) { nodes {
    ... on ProjectV2SingleSelectField { id name options { id name color description } }
  } } } }
}`;

const createFieldMutation = `mutation ($projectId: ID!, $name: String!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
  createProjectV2Field(input: { projectId: $projectId, dataType: SINGLE_SELECT, name: $name, singleSelectOptions: $options }) {
    clientMutationId
  }
}`;

const updateFieldOptionsMutation = `mutation ($fieldId: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
  updateProjectV2Field(input: { fieldId: $fieldId, singleSelectOptions: $options }) {
    clientMutationId
  }
}`;

/** The board fields sync.ts fills, by name, with the value each roadmap issue wants. */
const boardFields: { name: string; valueOf: (issue: RoadmapIssue) => string | null }[] = [
  { name: "Area", valueOf: (issue) => issue.area || null },
  { name: "Phase", valueOf: (issue) => issue.phase },
  { name: "Target", valueOf: (issue) => issue.milestone },
  { name: "Status", valueOf: (issue) => issue.status },
];

/** Runs the whole sync with the given options and returns what it did. */
export function runSync(options: SyncOptions): SyncSummary {
  const { gh, dryRun, log } = options;
  const pause = () => {
    if (options.pauseMilliseconds > 0) {
      Bun.sleepSync(options.pauseMilliseconds);
    }
  };

  function graphql<T>(query: string, variables: Record<string, unknown>): T {
    const inputPath = join(tmpdir(), `roadmap-graphql-${process.pid}.json`);
    writeFileSync(inputPath, JSON.stringify({ query, variables }));
    const parsed = JSON.parse(gh(["api", "graphql", "--input", inputPath])) as {
      data: T;
      errors?: unknown;
    };
    if (parsed.errors) {
      throw new Error(`GraphQL errors: ${JSON.stringify(parsed.errors)}`);
    }
    return parsed.data;
  }

  function syncLabels(): void {
    const existing = JSON.parse(
      gh([
        "label",
        "list",
        "--repo",
        repository,
        "--limit",
        "300",
        "--json",
        "name,color,description",
      ]),
    ) as { name: string; color: string; description: string }[];
    const wanted = [
      ...typeLabels,
      ...areas.map((area) => ({
        name: area.label,
        color: area.color,
        description: `Roadmap area: ${area.name}`,
      })),
    ];
    for (const label of wanted) {
      const current = existing.find((candidate) => candidate.name === label.name);
      if (
        current &&
        current.color.toLowerCase() === label.color &&
        current.description === label.description
      ) {
        continue;
      }
      log(`${current ? "update" : "create"} label: ${label.name}`);
      if (!dryRun) {
        gh([
          "label",
          "create",
          label.name,
          "--repo",
          repository,
          "--color",
          label.color,
          "--description",
          label.description,
          "--force",
        ]);
      }
    }
  }

  function syncMilestones(): void {
    const existing = JSON.parse(
      gh(["api", `repos/${repository}/milestones?state=all&per_page=100`]),
    ) as { number: number; title: string; description: string | null }[];
    for (const milestone of milestones) {
      const current = existing.find((candidate) => candidate.title === milestone.title);
      if (current && current.description === milestone.description) {
        continue;
      }
      log(`${current ? "update" : "create"} milestone: ${milestone.title}`);
      if (dryRun) {
        continue;
      }
      if (current) {
        gh([
          "api",
          "--method",
          "PATCH",
          `repos/${repository}/milestones/${current.number}`,
          "-f",
          `description=${milestone.description}`,
        ]);
      } else {
        gh([
          "api",
          "--method",
          "POST",
          `repos/${repository}/milestones`,
          "-f",
          `title=${milestone.title}`,
          "-f",
          `description=${milestone.description}`,
        ]);
      }
    }
  }

  function readFieldNodes(projectNumber: number): Record<string, FieldNode> {
    const data = graphql<{
      user: { projectV2: { fields: { nodes: Partial<FieldNode>[] } } };
    }>(fieldsQuery, { owner: projectOwner, number: projectNumber });
    const nodes: Record<string, FieldNode> = {};
    for (const { id, name, options: fieldOptions } of data.user.projectV2.fields.nodes) {
      // Only single select fields have options; the query leaves other fields empty.
      if (id && name && fieldOptions) {
        nodes[name] = { id, name, options: fieldOptions };
      }
    }
    return nodes;
  }

  function readFields(projectNumber: number): Record<string, FieldInfo> {
    return Object.fromEntries(
      Object.entries(readFieldNodes(projectNumber)).map(([name, node]) => [
        name,
        {
          id: node.id,
          options: Object.fromEntries(node.options.map((option) => [option.name, option.id])),
        },
      ]),
    );
  }

  /**
   * Adds the options a field is missing (a new area, phase or milestone). The existing options
   * are sent back with their ids, so no board item loses its value.
   */
  function addMissingOptions(field: FieldNode, wantedOptions: string[]): void {
    const known = new Set(field.options.map((option) => option.name));
    const missing = wantedOptions.filter((option) => !known.has(option));
    if (missing.length === 0) {
      return;
    }
    log(`add options to project field ${field.name}: ${missing.join(", ")}`);
    if (dryRun) {
      return;
    }
    graphql(updateFieldOptionsMutation, {
      fieldId: field.id,
      options: [
        ...field.options.map(({ id, name, color, description }) => ({
          id,
          name,
          color,
          description,
        })),
        ...missing.map((name) => ({ name, color: "GRAY", description: "" })),
      ],
    });
  }

  function syncProject(): ProjectInfo | null {
    let project = readJson<ProjectInfo | null>(options.projectPath, null);
    if (!project) {
      log(`create project: ${projectTitle}`);
      if (dryRun) {
        return null;
      }
      const created = JSON.parse(
        gh([
          "project",
          "create",
          "--owner",
          projectOwner,
          "--title",
          projectTitle,
          "--format",
          "json",
        ]),
      ) as { number: number; id: string; url: string };
      gh([
        "project",
        "link",
        String(created.number),
        "--owner",
        projectOwner,
        "--repo",
        repository,
      ]);
      gh([
        "project",
        "edit",
        String(created.number),
        "--owner",
        projectOwner,
        "--visibility",
        "PUBLIC",
        "--description",
        "Roadmap for DBTableSketch: every planned feature by area, phase and release.",
        "--readme",
        "Every issue here comes from the plan docs in `docs/plans/` and is kept in sync by `scripts/roadmap/sync.ts`. Status shows progress; Area, Phase and Target group the work.",
      ]);
      project = { number: created.number, id: created.id, url: created.url, fields: {} };
    }
    const wantedFields: Record<string, string[]> = {
      Area: areas.map((area) => area.name),
      Phase: phaseNames,
      Target: milestones.map((milestone) => milestone.title),
    };
    const existingFields = readFieldNodes(project.number);
    for (const [name, fieldOptions] of Object.entries(wantedFields)) {
      const existing = existingFields[name];
      if (existing) {
        addMissingOptions(existing, fieldOptions);
        continue;
      }
      log(`create project field: ${name}`);
      if (dryRun) {
        continue;
      }
      graphql(createFieldMutation, {
        projectId: project.id,
        name,
        options: fieldOptions.map((option) => ({ name: option, color: "GRAY", description: "" })),
      });
    }
    project.fields = readFields(project.number);
    if (!dryRun) {
      writeJson(options.projectPath, project);
    }
    return project;
  }

  /** Every board item, by id, with its field values keyed by lower-case field name. */
  function readBoard(project: ProjectInfo): Map<string, BoardItem> {
    const board = JSON.parse(
      gh([
        "project",
        "item-list",
        String(project.number),
        "--owner",
        projectOwner,
        "--limit",
        "5000",
        "--format",
        "json",
      ]),
    ) as { items: BoardItem[] };
    return new Map(board.items.map((item) => [item.id, item]));
  }

  /**
   * Gives each board item the Area, Phase, Target and Status its roadmap issue wants, and sets
   * only the fields that differ. An issue without a wanted Status (a task) keeps the Status it
   * has, or gets Todo when it has none.
   */
  function syncBoard(project: ProjectInfo, state: Record<string, IssueState>): number {
    const board = readBoard(project);
    let changed = 0;
    for (const issue of options.issues) {
      const entry = state[issue.key];
      const item = entry?.itemId ? board.get(entry.itemId) : undefined;
      if (!entry?.itemId || (!item && dryRun)) {
        continue;
      }
      const current = (fieldName: string) => {
        const value = item?.[fieldName.toLowerCase()];
        return typeof value === "string" ? value : "";
      };
      const changes: [string, string][] = [];
      for (const field of boardFields) {
        const wanted =
          field.valueOf(issue) ??
          (field.name === "Status" && current("Status") === "" ? newItemStatus : null);
        if (wanted !== null && current(field.name) !== wanted) {
          changes.push([field.name, wanted]);
        }
      }
      if (changes.length === 0) {
        continue;
      }
      log(
        `set board fields #${entry.number}: ${changes.map(([name, value]) => `${name} ${value}`).join(", ")}`,
      );
      changed += 1;
      if (dryRun) {
        continue;
      }
      const parts: string[] = [];
      changes.forEach(([fieldName, optionName], index) => {
        const field = project.fields[fieldName];
        const optionId = field?.options[optionName];
        if (!field || !optionId) {
          throw new Error(`The board has no ${fieldName} option "${optionName}"`);
        }
        parts.push(
          `f${index}: updateProjectV2ItemFieldValue(input: { projectId: "${project.id}", itemId: "${entry.itemId}", fieldId: "${field.id}", value: { singleSelectOptionId: "${optionId}" } }) { clientMutationId }`,
        );
      });
      graphql(`mutation { ${parts.join("\n")} }`, {});
    }
    return changed;
  }

  /** Roadmap keys whose issue is closed although its wanted Status is not Done. */
  function closedButNotDone(state: Record<string, IssueState>): string[] {
    const closed = JSON.parse(
      gh([
        "issue",
        "list",
        "--repo",
        repository,
        "--state",
        "closed",
        "--limit",
        "5000",
        "--json",
        "number",
      ]),
    ) as { number: number }[];
    const closedNumbers = new Set(closed.map((issue) => issue.number));
    return options.issues
      .filter((issue) => {
        const number = state[issue.key]?.number;
        return (
          number !== undefined &&
          closedNumbers.has(number) &&
          issue.status !== null &&
          issue.status !== boardStatusForAcceptance.Accepted
        );
      })
      .map((issue) => issue.key);
  }

  function syncIssues(project: ProjectInfo | null): {
    state: Record<string, IssueState>;
    created: number;
    updated: number;
  } {
    const state = readJson<Record<string, IssueState>>(options.statePath, {});
    const bodyPath = join(tmpdir(), `roadmap-body-${process.pid}.md`);
    let created = 0;
    let updated = 0;
    for (const issue of options.issues) {
      const hash = hashOf(issue.title, issue.body, issue.labels.join(","), issue.milestone);
      const current = state[issue.key];
      if (!current) {
        log(`create issue: ${issue.title}`);
        if (dryRun) {
          continue;
        }
        writeFileSync(bodyPath, issue.body);
        const url = gh([
          "issue",
          "create",
          "--repo",
          repository,
          "--title",
          issue.title,
          "--body-file",
          bodyPath,
          "--milestone",
          issue.milestone,
          ...issue.labels.flatMap((label) => ["--label", label]),
        ]);
        state[issue.key] = { number: Number(url.split("/").pop()), hash };
        writeJson(options.statePath, state);
        created += 1;
        pause();
      } else if (current.hash !== hash) {
        log(`update issue #${current.number}: ${issue.title}`);
        if (dryRun) {
          continue;
        }
        writeFileSync(bodyPath, issue.body);
        gh([
          "issue",
          "edit",
          String(current.number),
          "--repo",
          repository,
          "--title",
          issue.title,
          "--body-file",
          bodyPath,
          "--milestone",
          issue.milestone,
          ...issue.labels.flatMap((label) => ["--add-label", label]),
        ]);
        current.hash = hash;
        writeJson(options.statePath, state);
        updated += 1;
        pause();
      }
      const entry = state[issue.key];
      if (!project || !entry || dryRun) {
        continue;
      }
      if (!entry.itemId) {
        const item = JSON.parse(
          gh([
            "project",
            "item-add",
            String(project.number),
            "--owner",
            projectOwner,
            "--url",
            `https://github.com/${repository}/issues/${entry.number}`,
            "--format",
            "json",
          ]),
        ) as { id: string };
        entry.itemId = item.id;
        writeJson(options.statePath, state);
      }
    }
    log(`issues: ${created} created, ${updated} updated, ${options.issues.length} in the roadmap`);
    return { state, created, updated };
  }

  syncLabels();
  syncMilestones();
  const project = syncProject();
  const { state, created, updated } = syncIssues(project);
  const boardItemsChanged = project ? syncBoard(project, state) : 0;
  log(`board: ${boardItemsChanged} items ${dryRun ? "to change" : "changed"}`);
  const closed = closedButNotDone(state);
  if (closed.length > 0) {
    log(`closed although the plan does not say Done (reopen by hand): ${closed.join(", ")}`);
  }
  const known = new Set(options.issues.map((issue) => issue.key));
  const orphans = Object.keys(state).filter((key) => !known.has(key));
  if (orphans.length > 0) {
    log(`not in the plan any more (close or re-plan by hand): ${orphans.join(", ")}`);
  }
  return {
    created,
    updated,
    total: options.issues.length,
    orphans,
    boardItemsChanged,
    closedButNotDone: closed,
  };
}

if (import.meta.main) {
  runSync({
    gh: realGh,
    statePath: join(import.meta.dir, "roadmap-issue-numbers.json"),
    projectPath: join(import.meta.dir, "roadmap-project.json"),
    dryRun: process.argv.includes("--dry-run"),
    pauseMilliseconds: 1200,
    issues: buildRoadmap(),
    log: (line) => console.log(line),
  });
}
