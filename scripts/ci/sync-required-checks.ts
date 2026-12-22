// Makes every check required on develop and main (12-phase-0.md W10, as in SendMock): the
// "Core Protection" ruleset requires each check that passed on a pull request's latest commit
// (every workflow reports all of its jobs on every pull request, as no-ops when nothing it
// covers changed), and blocks any pull request that adds a CodeQL alert. Run it again after a
// pull request adds a job.
//
//     bun scripts/ci/sync-required-checks.ts <pull request>           # print the change
//     bun scripts/ci/sync-required-checks.ts <pull request> --apply   # write it (admin gh login)
import { macosCheckName } from "./gate";
import {
  repository,
  type Ruleset,
  type RulesetRule,
  rulesetName,
  runGitHubApi,
} from "./repo-settings";

export type CheckRun = { name: string; conclusion: string | null; app: { id: number } };
export type RequiredCheck = { context: string; integration_id: number };

/**
 * Each passed check once, sorted by name; skipped and failed ones are not required. The macOS
 * Rust check never is: the `passed` gate decides whether a pull request may merge without it.
 */
export function selectRequiredChecks(checkRuns: CheckRun[]): RequiredCheck[] {
  const requiredChecks = new Map<string, RequiredCheck>();
  for (const checkRun of checkRuns) {
    if (checkRun.conclusion !== "success" || checkRun.name === macosCheckName) {
      continue;
    }
    requiredChecks.set(`${checkRun.app.id} ${checkRun.name}`, {
      context: checkRun.name,
      integration_id: checkRun.app.id,
    });
  }
  return [...requiredChecks.values()].sort((first, second) =>
    first.context.localeCompare(second.context),
  );
}

/** The ruleset's rules with these required checks and the CodeQL rule; other rules are kept. */
export function withRequiredChecks(
  rules: RulesetRule[],
  requiredChecks: RequiredCheck[],
): RulesetRule[] {
  const keptRules = rules.filter(
    (rule) => rule.type !== "required_status_checks" && rule.type !== "code_scanning",
  );
  return [
    ...keptRules,
    {
      type: "required_status_checks",
      parameters: {
        strict_required_status_checks_policy: false,
        do_not_enforce_on_create: false,
        required_status_checks: requiredChecks,
      },
    },
    {
      type: "code_scanning",
      parameters: {
        code_scanning_tools: [
          { tool: "CodeQL", security_alerts_threshold: "all", alerts_threshold: "all" },
        ],
      },
    },
  ];
}

if (import.meta.main) {
  const pullRequestNumber = process.argv[2];
  if (pullRequestNumber === undefined || !/^\d+$/.test(pullRequestNumber)) {
    console.error("Usage: bun scripts/ci/sync-required-checks.ts <pull request> [--apply]");
    process.exit(2);
  }
  const headCommit = runGitHubApi([
    `repos/${repository}/pulls/${pullRequestNumber}`,
    "--jq",
    ".head.sha",
  ]).trim();
  const checkRuns = runGitHubApi([
    "--paginate",
    `repos/${repository}/commits/${headCommit}/check-runs?per_page=100`,
    "--jq",
    ".check_runs[] | {name, conclusion, app: {id: .app.id}}",
  ])
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as CheckRun);
  const requiredChecks = selectRequiredChecks(checkRuns);
  const summaries = JSON.parse(runGitHubApi([`repos/${repository}/rulesets`])) as Ruleset[];
  const summary = summaries.find((ruleset) => ruleset.name === rulesetName);
  if (!summary) {
    console.error(
      `No ruleset named ${rulesetName}; run bun scripts/ci/repo-settings.ts --apply first.`,
    );
    process.exit(1);
  }
  const ruleset = JSON.parse(
    runGitHubApi([`repos/${repository}/rulesets/${summary.id}`]),
  ) as Ruleset;
  console.log(
    `${rulesetName} will require ${requiredChecks.length} checks from ${headCommit.slice(0, 8)}:\n` +
      requiredChecks.map((requiredCheck) => `  ${requiredCheck.context}`).join("\n") +
      "\n  and no new CodeQL alert of any severity",
  );
  if (!process.argv.includes("--apply")) {
    console.log("Dry run; pass --apply to write it.");
    process.exit(0);
  }
  runGitHubApi(
    ["--method", "PUT", `repos/${repository}/rulesets/${ruleset.id}`, "--input", "-"],
    JSON.stringify({ rules: withRequiredChecks(ruleset.rules, requiredChecks) }),
  );
  console.log("Applied.");
}
