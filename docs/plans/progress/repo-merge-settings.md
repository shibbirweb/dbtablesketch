# Repository merge settings without a write token

Task: make the DR-01.4 live check read the repository's merge settings
without a write token (#272, DR-01, Next up 5). Maintenance worktree
`worktrees/repo-merge-settings`, branch `ci/repo-merge-settings` from
`develop` at `d8778d6`.

## Problem

DR-01.4 was always skipped in CI. `GET /repos/{owner}/{repo}` returns
`allow_merge_commit`, `allow_squash_merge`, `allow_rebase_merge` and
`merge_commit_title` only to a token that can write to the repository's
contents (GitHub REST docs, "Get a repository"). The owner's
`REPOSITORY_SETTINGS_TOKEN` secret (fine-grained, Administration: read)
did not return them either. The owner decided (2026-12-01) not to give CI a
write token.

## Done

- GraphQL schema (`https://docs.github.com/public/fpt/schema.docs.graphql`,
  read 2026-12-01): `Repository.mergeCommitAllowed`, `squashMergeAllowed`,
  `rebaseMergeAllowed` (`Boolean!`) and `mergeCommitTitle`
  (`MergeCommitTitle!`, the same values as REST: `PR_TITLE`,
  `MERGE_MESSAGE`) carry no access note, while restricted fields on the
  same type do (for example "Requires repository administration access").
  That the workflow token gets them: (verify) on this pull request's CI run.
- Locally with the owner's admin login the GraphQL query returns all four
  (proves the query, not the token's access).
- `scripts/ci/repo-settings.ts`: `readRepositorySettings` takes the default
  branch from REST and the merge settings only from GraphQL
  (`readMergeSettings`, `mergeSettingsFromGraphQl`), so every token reads the
  same source. GraphQL errors are collected, not thrown.
  `mergeProblems` names the missing fields. `describeMergeSettingsReading`
  gives one log line: the source, whether the four fields came back, and
  any errors. `--apply` still writes through REST.
- `scripts/ci/repo-settings.test.ts`: unit tests for the GraphQL mapping
  (good, bad, nulls, missing) and the log line. The live DR-01.4 test now
  runs whenever `CHECK_REPOSITORY_SETTINGS=true` (no longer skipped when the
  settings are unreadable, so a token without access fails it) and logs the
  reading first.
- `.github/workflows/ci.yml`: the acceptance job uses `github.token` only;
  the `REPOSITORY_SETTINGS_TOKEN` fallback is gone.
- `docs/plans/12-phase-0.md` W10: the plan no longer asks for the secret;
  the GraphQL source and the owner's no-write-token decision are recorded.

## Left

- CI on the pull request: the acceptance job log must show "Merge settings
  read through the GraphQL API: all four fields came back" and DR-01.4
  passed. Then drop the "(verify ...)" in `12-phase-0.md` and here.
- If GraphQL does not return them: put DR-01.4's live test back behind the
  readable check, keep it skipped, and report to the adviser what each
  source returned.
- For the adviser: tick DR-01.4 once the acceptance job shows it passed;
  in `PROGRESS.md` replace Next up 5 (the secret) with "DR-01.4 is read
  through GraphQL with the workflow token; tick it" (or drop it once
  ticked). The owner can delete the `REPOSITORY_SETTINGS_TOKEN` secret and
  its token, nothing reads them now.

## State

- Branch `ci/repo-merge-settings`, pushed with this commit; the pull
  request into `develop` is opened right after it. CI: not run yet.

## Update log

- 2026-12-01: GraphQL source for the merge settings, live DR-01.4 test runs
  in CI, secret fallback removed.
