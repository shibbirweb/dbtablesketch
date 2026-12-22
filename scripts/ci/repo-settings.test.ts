// Repository settings (12-phase-0.md W10, DR-01). The rule tests run everywhere on fixtures; the
// DR-01 tests read the real repository through the GitHub API (the merge settings through
// GraphQL) and run where CHECK_REPOSITORY_SETTINGS=true (the CI acceptance job, with the
// read-only workflow token).
import { describe, expect, test } from "bun:test";

import {
  branchProblems,
  describeMergeSettingsReading,
  mergeProblems,
  mergeSettingsFromGraphQl,
  readRepositorySettings,
  type RepositorySettings,
  rulesetProblems,
  withBaseRules,
} from "./repo-settings";
import { selectRequiredChecks, withRequiredChecks } from "./sync-required-checks";

const isLiveCheck = process.env.CHECK_REPOSITORY_SETTINGS === "true";

const goodSettings: RepositorySettings = {
  repository: {
    default_branch: "develop",
    allow_merge_commit: true,
    allow_squash_merge: false,
    allow_rebase_merge: false,
    merge_commit_title: "PR_TITLE",
  },
  branchNames: ["develop", "main", "feat/x"],
  rulesets: [
    {
      id: 1,
      name: "Core Protection",
      target: "branch",
      enforcement: "active",
      conditions: { ref_name: { include: ["refs/heads/develop", "refs/heads/main"], exclude: [] } },
      bypass_actors: [],
      rules: withRequiredChecks(withBaseRules([]), [{ context: "passed", integration_id: 15368 }]),
    },
  ],
};

function changedRuleset(change: Partial<RepositorySettings["rulesets"][number]>) {
  const [ruleset] = goodSettings.rulesets;
  return { ...goodSettings, rulesets: [{ ...ruleset!, ...change }] };
}

describe("repository settings rules", () => {
  test("good settings have no problems", () => {
    expect(branchProblems(goodSettings)).toEqual([]);
    expect(rulesetProblems(goodSettings)).toEqual([]);
    expect(mergeProblems(goodSettings)).toEqual([]);
  });

  test("a wrong default branch or a missing main is a problem", () => {
    const settings = {
      ...goodSettings,
      repository: { ...goodSettings.repository, default_branch: "main" },
      branchNames: ["develop"],
    };
    expect(branchProblems(settings)).toEqual([
      "the default branch is main, not develop",
      "there is no main branch",
    ]);
  });

  test("the ruleset must cover both branches, require checks and CodeQL, and have no bypass", () => {
    const rules = goodSettings.rulesets[0]!.rules.filter(
      (rule) => rule.type !== "code_scanning" && rule.type !== "non_fast_forward",
    );
    const settings = changedRuleset({
      conditions: { ref_name: { include: ["refs/heads/develop"] } },
      bypass_actors: [{ actor_type: "RepositoryRole" }],
      rules,
    });
    expect(rulesetProblems(settings)).toEqual([
      "Core Protection does not cover refs/heads/main",
      "Core Protection lets someone bypass it",
      "Core Protection has no non_fast_forward rule",
      "Core Protection does not require CodeQL results",
    ]);
    expect(rulesetProblems({ ...goodSettings, rulesets: [] })).toEqual([
      "no ruleset named Core Protection",
    ]);
  });

  test("squash, rebase, another title or unreadable settings are problems", () => {
    const settings = {
      ...goodSettings,
      repository: {
        ...goodSettings.repository,
        allow_squash_merge: true,
        allow_rebase_merge: true,
        merge_commit_title: "MERGE_MESSAGE",
      },
    };
    expect(mergeProblems(settings)).toEqual([
      "squash merging is on",
      "rebase merging is on",
      "the merge commit title is MERGE_MESSAGE, not the pull request title",
    ]);
    expect(mergeProblems({ ...goodSettings, repository: { default_branch: "develop" } })).toEqual([
      "the merge settings are not readable with this token (missing allow_merge_commit, allow_squash_merge, allow_rebase_merge, merge_commit_title)",
    ]);
    const withoutTitle = { ...goodSettings.repository, merge_commit_title: undefined };
    expect(mergeProblems({ ...goodSettings, repository: withoutTitle })).toEqual([
      "the merge settings are not readable with this token (missing merge_commit_title)",
    ]);
  });

  test("GraphQL's merge settings take their REST names", () => {
    expect(
      mergeSettingsFromGraphQl({
        mergeCommitAllowed: true,
        squashMergeAllowed: false,
        rebaseMergeAllowed: false,
        mergeCommitTitle: "PR_TITLE",
      }),
    ).toEqual({
      allow_merge_commit: true,
      allow_squash_merge: false,
      allow_rebase_merge: false,
      merge_commit_title: "PR_TITLE",
    });
    const settings = {
      ...goodSettings,
      repository: {
        default_branch: "develop",
        ...mergeSettingsFromGraphQl({
          mergeCommitAllowed: true,
          squashMergeAllowed: true,
          rebaseMergeAllowed: false,
          mergeCommitTitle: "MERGE_MESSAGE",
        }),
      },
    };
    expect(mergeProblems(settings)).toEqual([
      "squash merging is on",
      "the merge commit title is MERGE_MESSAGE, not the pull request title",
    ]);
  });

  test("merge settings GraphQL leaves out or nulls stay unset", () => {
    expect(mergeSettingsFromGraphQl(null)).toEqual({});
    expect(
      mergeSettingsFromGraphQl({ mergeCommitAllowed: null, squashMergeAllowed: false }),
    ).toEqual({ allow_squash_merge: false });
  });

  test("the merge settings log line names the source and what came back", () => {
    expect(
      describeMergeSettingsReading({ source: "the GraphQL API", missingFields: [], errors: [] }),
    ).toBe("Merge settings read through the GraphQL API: all four fields came back");
    expect(
      describeMergeSettingsReading({
        source: "the GraphQL API",
        missingFields: ["allow_merge_commit"],
        errors: ["FORBIDDEN"],
      }),
    ).toBe(
      "Merge settings read through the GraphQL API: missing allow_merge_commit; errors: FORBIDDEN",
    );
    expect(describeMergeSettingsReading(undefined)).toBe("Merge settings: not read");
  });

  test("base rules keep other rules and allow only merge commits", () => {
    const rules = withBaseRules([
      {
        type: "pull_request",
        parameters: { allowed_merge_methods: ["squash"], required_approving_review_count: 1 },
      },
      { type: "required_status_checks", parameters: {} },
    ]);
    expect(rules.map((rule) => rule.type)).toEqual([
      "deletion",
      "non_fast_forward",
      "pull_request",
      "required_status_checks",
    ]);
    expect(rules[2]?.parameters).toMatchObject({
      allowed_merge_methods: ["merge"],
      required_approving_review_count: 1,
    });
  });

  test("required checks are the passed checks except macOS, once each, sorted", () => {
    const checks = selectRequiredChecks([
      { name: "rust (ubuntu-latest)", conclusion: "success", app: { id: 15368 } },
      { name: "passed", conclusion: "success", app: { id: 15368 } },
      { name: "passed", conclusion: "success", app: { id: 15368 } },
      { name: "rust (macos-latest)", conclusion: "success", app: { id: 15368 } },
      { name: "flaky", conclusion: "failure", app: { id: 15368 } },
      { name: "skipped", conclusion: "skipped", app: { id: 15368 } },
    ]);
    expect(checks).toEqual([
      { context: "passed", integration_id: 15368 },
      { context: "rust (ubuntu-latest)", integration_id: 15368 },
    ]);
  });
});

describe("the real repository", () => {
  const settings = isLiveCheck ? readRepositorySettings() : goodSettings;
  if (isLiveCheck) {
    // The job log shows which source the merge settings came from and whether they came back.
    console.log(describeMergeSettingsReading(settings.mergeSettingsReading));
  }

  test.if(isLiveCheck)("DR-01.1 develop is the default branch and main exists", () => {
    expect(branchProblems(settings)).toEqual([]);
  });

  test.if(isLiveCheck)(
    "DR-01.3 the Core Protection ruleset protects develop and main with every check and CodeQL",
    () => {
      expect(rulesetProblems(settings)).toEqual([]);
    },
  );

  test.if(isLiveCheck)(
    "DR-01.4 pull requests merge only with a merge commit titled after them",
    () => {
      expect(mergeProblems(settings)).toEqual([]);
    },
  );
});
