// The repository settings Phase 0 relies on (12-phase-0.md W10, DR-01): `develop` is the default
// branch and `main` exists; the "Core Protection" ruleset on both branches requires a pull
// request, every check and CodeQL results, and blocks force pushes and deletion; pull requests
// merge only with a merge commit titled after the pull request.
//
//     bun scripts/ci/repo-settings.ts           # read the settings through gh (the merge settings
//                                               # through GraphQL) and report problems
//     bun scripts/ci/repo-settings.ts --apply   # write the merge settings and the ruleset's base
//                                               # rules (a repository admin's gh login); required
//                                               # checks come from sync-required-checks.ts
import { spawnSync } from "node:child_process";

export const repository = "shibbirweb/dbtablesketch";
export const rulesetName = "Core Protection";
export const protectedBranches = ["refs/heads/develop", "refs/heads/main"];

export type RulesetRule = { type: string; parameters?: Record<string, unknown> };
export type Ruleset = {
  id: number;
  name: string;
  target: string;
  enforcement: string;
  conditions?: { ref_name?: { include?: string[]; exclude?: string[] } };
  bypass_actors?: unknown[];
  rules: RulesetRule[];
};
export type RepositoryInfo = {
  default_branch: string;
  allow_merge_commit?: boolean;
  allow_squash_merge?: boolean;
  allow_rebase_merge?: boolean;
  merge_commit_title?: string;
};
/** Where the merge settings came from, which of them came back, and any errors on the way. */
export type MergeSettingsReading = {
  source: string;
  missingFields: string[];
  errors: string[];
};
export type RepositorySettings = {
  repository: RepositoryInfo;
  branchNames: string[];
  rulesets: Ruleset[];
  mergeSettingsReading?: MergeSettingsReading;
};

/** The merge settings DR-01.4 asks for. */
export const mergeSettings = {
  allow_merge_commit: true,
  allow_squash_merge: false,
  allow_rebase_merge: false,
  merge_commit_title: "PR_TITLE",
  merge_commit_message: "PR_BODY",
} as const;

function ruleOf(ruleset: Ruleset, type: string): RulesetRule | undefined {
  return ruleset.rules.find((rule) => rule.type === type);
}

/** DR-01.1: the default branch and `main`. */
export function branchProblems(settings: RepositorySettings): string[] {
  const problems: string[] = [];
  if (settings.repository.default_branch !== "develop") {
    problems.push(`the default branch is ${settings.repository.default_branch}, not develop`);
  }
  if (!settings.branchNames.includes("main")) {
    problems.push("there is no main branch");
  }
  return problems;
}

/** DR-01.3 (and DR-01.4's merge commits only): the ruleset protecting develop and main. */
export function rulesetProblems(settings: RepositorySettings): string[] {
  const ruleset = settings.rulesets.find((candidate) => candidate.name === rulesetName);
  if (!ruleset) {
    return [`no ruleset named ${rulesetName}`];
  }
  const problems: string[] = [];
  if (ruleset.target !== "branch" || ruleset.enforcement !== "active") {
    problems.push(`${rulesetName} must be an active branch ruleset`);
  }
  const included = ruleset.conditions?.ref_name?.include ?? [];
  const excluded = ruleset.conditions?.ref_name?.exclude ?? [];
  for (const branch of protectedBranches) {
    if (!included.includes(branch) || excluded.includes(branch)) {
      problems.push(`${rulesetName} does not cover ${branch}`);
    }
  }
  const methods = ruleOf(ruleset, "pull_request")?.parameters?.allowed_merge_methods;
  if (JSON.stringify(methods) !== JSON.stringify(["merge"])) {
    problems.push(
      `${rulesetName} allows the merge methods ${JSON.stringify(methods)}, not only merge`,
    );
  }
  if ((ruleset.bypass_actors ?? []).length > 0) {
    problems.push(`${rulesetName} lets someone bypass it`);
  }
  for (const type of ["pull_request", "deletion", "non_fast_forward"]) {
    if (!ruleOf(ruleset, type)) {
      problems.push(`${rulesetName} has no ${type} rule`);
    }
  }
  const requiredChecks = ruleOf(ruleset, "required_status_checks")?.parameters
    ?.required_status_checks;
  if (!Array.isArray(requiredChecks) || requiredChecks.length === 0) {
    problems.push(`${rulesetName} requires no checks`);
  }
  const scanningTools = ruleOf(ruleset, "code_scanning")?.parameters?.code_scanning_tools;
  const hasCodeQl =
    Array.isArray(scanningTools) &&
    scanningTools.some((tool) => (tool as { tool?: string }).tool === "CodeQL");
  if (!hasCodeQl) {
    problems.push(`${rulesetName} does not require CodeQL results`);
  }
  return problems;
}

/** DR-01.4: the repository allows merge commits only, titled after the pull request. */
export function mergeProblems(settings: RepositorySettings): string[] {
  const problems: string[] = [];
  const info = settings.repository;
  const missingFields = missingMergeSettingFields(info);
  if (missingFields.length > 0) {
    return [
      `the merge settings are not readable with this token (missing ${missingFields.join(", ")})`,
    ];
  }
  if (!info.allow_merge_commit) {
    problems.push("merge commits are off");
  }
  if (info.allow_squash_merge !== false) {
    problems.push("squash merging is on");
  }
  if (info.allow_rebase_merge !== false) {
    problems.push("rebase merging is on");
  }
  if (info.merge_commit_title !== mergeSettings.merge_commit_title) {
    problems.push(
      `the merge commit title is ${info.merge_commit_title}, not the pull request title`,
    );
  }
  return problems;
}

export function repositorySettingsProblems(settings: RepositorySettings): string[] {
  return [...branchProblems(settings), ...rulesetProblems(settings), ...mergeProblems(settings)];
}

/** The ruleset's rules with the base rules set: merge commits only, no force push, no deletion. */
export function withBaseRules(rules: RulesetRule[]): RulesetRule[] {
  const pullRequestRule = rules.find((rule) => rule.type === "pull_request");
  const otherRules = rules.filter(
    (rule) => !["pull_request", "deletion", "non_fast_forward"].includes(rule.type),
  );
  return [
    { type: "deletion" },
    { type: "non_fast_forward" },
    {
      type: "pull_request",
      parameters: {
        required_approving_review_count: 0,
        dismiss_stale_reviews_on_push: false,
        require_code_owner_review: false,
        require_last_push_approval: false,
        required_review_thread_resolution: false,
        ...pullRequestRule?.parameters,
        allowed_merge_methods: ["merge"],
      },
    },
    ...otherRules,
  ];
}

export function runGitHubApi(apiArguments: string[], requestBody?: string): string {
  const result = spawnSync("gh", ["api", ...apiArguments], {
    encoding: "utf8",
    input: requestBody,
  });
  if (result.status !== 0) {
    throw new Error(`gh api ${apiArguments.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

/** The merge settings DR-01.4 reads, under their REST names. */
export const mergeSettingFieldNames = [
  "allow_merge_commit",
  "allow_squash_merge",
  "allow_rebase_merge",
  "merge_commit_title",
] as const;

export function missingMergeSettingFields(info: RepositoryInfo): string[] {
  return mergeSettingFieldNames.filter((fieldName) => info[fieldName] === undefined);
}

/**
 * The merge settings through GraphQL. REST returns them only to a token that can write to the
 * repository's contents; GraphQL's Repository fields carry no such note, so the read-only
 * workflow token can read them.
 */
export const mergeSettingsQuery = `query ($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    mergeCommitAllowed
    squashMergeAllowed
    rebaseMergeAllowed
    mergeCommitTitle
  }
}`;

export type GraphQlMergeSettings = {
  mergeCommitAllowed?: boolean | null;
  squashMergeAllowed?: boolean | null;
  rebaseMergeAllowed?: boolean | null;
  mergeCommitTitle?: string | null;
};

/** GraphQL's merge settings under their REST names; a field GraphQL left out stays unset. */
export function mergeSettingsFromGraphQl(
  repositoryNode: GraphQlMergeSettings | null | undefined,
): Partial<RepositoryInfo> {
  const mergeSettingsFields: Partial<RepositoryInfo> = {};
  if (typeof repositoryNode?.mergeCommitAllowed === "boolean") {
    mergeSettingsFields.allow_merge_commit = repositoryNode.mergeCommitAllowed;
  }
  if (typeof repositoryNode?.squashMergeAllowed === "boolean") {
    mergeSettingsFields.allow_squash_merge = repositoryNode.squashMergeAllowed;
  }
  if (typeof repositoryNode?.rebaseMergeAllowed === "boolean") {
    mergeSettingsFields.allow_rebase_merge = repositoryNode.rebaseMergeAllowed;
  }
  if (typeof repositoryNode?.mergeCommitTitle === "string") {
    mergeSettingsFields.merge_commit_title = repositoryNode.mergeCommitTitle;
  }
  return mergeSettingsFields;
}

/** Reads the merge settings through GraphQL; errors are reported, not thrown. */
export function readMergeSettings(): {
  mergeSettingsFields: Partial<RepositoryInfo>;
  errors: string[];
} {
  const [owner, name] = repository.split("/");
  const result = spawnSync(
    "gh",
    [
      "api",
      "graphql",
      "-f",
      `query=${mergeSettingsQuery}`,
      "-f",
      `owner=${owner}`,
      "-f",
      `name=${name}`,
    ],
    { encoding: "utf8" },
  );
  const errors: string[] = [];
  let response: { data?: { repository?: GraphQlMergeSettings | null }; errors?: unknown[] } = {};
  try {
    response = JSON.parse(result.stdout || "{}");
  } catch {
    errors.push(`not JSON: ${result.stdout.trim()}`);
  }
  for (const graphQlError of response.errors ?? []) {
    errors.push(JSON.stringify(graphQlError));
  }
  if (result.status !== 0 && result.stderr.trim() !== "") {
    errors.push(result.stderr.trim());
  }
  return { mergeSettingsFields: mergeSettingsFromGraphQl(response.data?.repository), errors };
}

/** One log line saying where the merge settings came from and whether they came back. */
export function describeMergeSettingsReading(reading: MergeSettingsReading | undefined): string {
  if (!reading) {
    return "Merge settings: not read";
  }
  const outcome =
    reading.missingFields.length === 0
      ? "all four fields came back"
      : `missing ${reading.missingFields.join(", ")}`;
  const errors = reading.errors.length > 0 ? `; errors: ${reading.errors.join(" | ")}` : "";
  return `Merge settings read through ${reading.source}: ${outcome}${errors}`;
}

/** Everything the checks need, read through gh (GH_TOKEN in CI). */
export function readRepositorySettings(): RepositorySettings {
  // REST gives the default branch; the merge settings come only from GraphQL, so the check
  // reads the same source with every token.
  const restRepository = JSON.parse(runGitHubApi([`repos/${repository}`])) as RepositoryInfo;
  const { mergeSettingsFields, errors } = readMergeSettings();
  const repositoryInfo: RepositoryInfo = {
    default_branch: restRepository.default_branch,
    ...mergeSettingsFields,
  };
  const mergeSettingsReading: MergeSettingsReading = {
    source: "the GraphQL API",
    missingFields: missingMergeSettingFields(repositoryInfo),
    errors,
  };
  const branchNames = runGitHubApi([
    "--paginate",
    `repos/${repository}/branches?per_page=100`,
    "--jq",
    ".[].name",
  ])
    .split("\n")
    .filter((line) => line !== "");
  const rulesetSummaries = JSON.parse(runGitHubApi([`repos/${repository}/rulesets`])) as {
    id: number;
  }[];
  const rulesets = rulesetSummaries.map(
    (summary) =>
      JSON.parse(runGitHubApi([`repos/${repository}/rulesets/${summary.id}`])) as Ruleset,
  );
  return { repository: repositoryInfo, branchNames, rulesets, mergeSettingsReading };
}

if (import.meta.main) {
  if (process.argv.includes("--apply")) {
    runGitHubApi(
      ["--method", "PATCH", `repos/${repository}`, "--input", "-"],
      JSON.stringify(mergeSettings),
    );
    const ruleset = readRepositorySettings().rulesets.find((item) => item.name === rulesetName);
    const rules = withBaseRules(ruleset?.rules ?? []);
    const body = JSON.stringify({
      name: rulesetName,
      target: "branch",
      enforcement: "active",
      bypass_actors: [],
      conditions: { ref_name: { include: protectedBranches, exclude: [] } },
      rules,
    });
    if (ruleset) {
      runGitHubApi(
        ["--method", "PUT", `repos/${repository}/rulesets/${ruleset.id}`, "--input", "-"],
        body,
      );
    } else {
      runGitHubApi(["--method", "POST", `repos/${repository}/rulesets`, "--input", "-"], body);
    }
    console.log("Applied the merge settings and the ruleset's base rules.");
  }
  const settings = readRepositorySettings();
  console.log(describeMergeSettingsReading(settings.mergeSettingsReading));
  const problems = repositorySettingsProblems(settings);
  if (problems.length > 0) {
    console.error(
      `Repository settings problems:\n${problems.map((problem) => `  ${problem}`).join("\n")}`,
    );
    process.exit(1);
  }
  console.log("Repository settings match DR-01.1, DR-01.3 and DR-01.4.");
}
