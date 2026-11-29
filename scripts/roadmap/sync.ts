// Syncs the roadmap to GitHub: labels, milestones, the project board and its fields, and one
// issue per roadmap item (plan.ts). Safe to run again: issue numbers and project item ids are
// kept in roadmap-issue-numbers.json, and only what changed is updated.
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
  milestones,
  phaseNames,
  projectOwner,
  projectTitle,
  repository,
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

export type SyncSummary = { created: number; updated: number; total: number; orphans: string[] };

type IssueState = { number: number; itemId?: string; hash?: string; fieldsHash?: string };
type FieldInfo = { id: string; options: Record<string, string> };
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
    ... on ProjectV2SingleSelectField { id name options { id name } }
  } } } }
}`;

const createFieldMutation = `mutation ($projectId: ID!, $name: String!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
  createProjectV2Field(input: { projectId: $projectId, dataType: SINGLE_SELECT, name: $name, singleSelectOptions: $options }) {
    clientMutationId
  }
}`;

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

  function readFields(projectNumber: number): Record<string, FieldInfo> {
    const data = graphql<{
      user: {
        projectV2: {
          fields: {
            nodes: (
              | { id: string; name: string; options: { id: string; name: string }[] }
              | Record<string, never>
            )[];
          };
        };
      };
    }>(fieldsQuery, { owner: projectOwner, number: projectNumber });
    const fields: Record<string, FieldInfo> = {};
    for (const node of data.user.projectV2.fields.nodes) {
      if ("options" in node && node.options) {
        fields[node.name] = {
          id: node.id,
          options: Object.fromEntries(node.options.map((option) => [option.name, option.id])),
        };
      }
    }
    return fields;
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
    let fields = readFields(project.number);
    for (const [name, fieldOptions] of Object.entries(wantedFields)) {
      if (fields[name]) {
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
    fields = readFields(project.number);
    project.fields = fields;
    if (!dryRun) {
      writeJson(options.projectPath, project);
    }
    return project;
  }

  /**
   * Sets Area, Phase and Target. Status is set to Todo only for an item just added to the
   * board, so a later phase or milestone change never resets an item someone moved to Done.
   */
  function setFields(
    project: ProjectInfo,
    itemId: string,
    issue: RoadmapIssue,
    isNew: boolean,
  ): void {
    const values: [string, string][] = [
      ...(isNew ? ([["Status", "Todo"]] as [string, string][]) : []),
      ["Area", issue.area],
      ["Phase", issue.phase],
      ["Target", issue.milestone],
    ];
    const parts: string[] = [];
    values.forEach(([fieldName, optionName], index) => {
      const field = project.fields[fieldName];
      const optionId = field?.options[optionName];
      if (!field || !optionId) {
        return;
      }
      parts.push(
        `f${index}: updateProjectV2ItemFieldValue(input: { projectId: "${project.id}", itemId: "${itemId}", fieldId: "${field.id}", value: { singleSelectOptionId: "${optionId}" } }) { clientMutationId }`,
      );
    });
    if (parts.length > 0) {
      graphql(`mutation { ${parts.join("\n")} }`, {});
    }
  }

  function syncIssues(project: ProjectInfo | null): SyncSummary {
    const state = readJson<Record<string, IssueState>>(options.statePath, {});
    const bodyPath = join(tmpdir(), `roadmap-body-${process.pid}.md`);
    let created = 0;
    let updated = 0;
    for (const issue of options.issues) {
      const hash = hashOf(issue.title, issue.body, issue.labels.join(","), issue.milestone);
      const fieldsHash = hashOf(issue.area, issue.phase, issue.milestone);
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
      let isNew = false;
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
        isNew = true;
        writeJson(options.statePath, state);
      }
      if (entry.fieldsHash !== fieldsHash) {
        setFields(project, entry.itemId, issue, isNew || entry.fieldsHash === undefined);
        entry.fieldsHash = fieldsHash;
        writeJson(options.statePath, state);
      }
    }
    const known = new Set(options.issues.map((issue) => issue.key));
    const orphans = Object.keys(state).filter((key) => !known.has(key));
    log(`issues: ${created} created, ${updated} updated, ${options.issues.length} in the roadmap`);
    if (orphans.length > 0) {
      log(`not in the plan any more (close or re-plan by hand): ${orphans.join(", ")}`);
    }
    return { created, updated, total: options.issues.length, orphans };
  }

  syncLabels();
  syncMilestones();
  const project = syncProject();
  return syncIssues(project);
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
