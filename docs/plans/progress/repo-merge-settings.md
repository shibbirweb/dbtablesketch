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
  Verified on #367 (run 46569494958, acceptance job): with `GH_TOKEN` set
  to the workflow token (`contents: read`) the log shows "Merge settings
  read through the GraphQL API: all four fields came back" and "(pass) the
  real repository > DR-01.4 pull requests merge only with a merge commit
  titled after them"; the acceptance check reports "DR-01: 4 / 4 criteria
  have tests, 4 passed in this run".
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

- Nothing on this branch. For the adviser: tick DR-01.4 (the acceptance
  job on #367 shows it passed). In `PROGRESS.md` drop Next up 5 (the
  `REPOSITORY_SETTINGS_TOKEN` secret) once ticked, or until then say
  "DR-01.4: read through GraphQL with the workflow token (#367); tick it
  once #367 merges". The owner can delete the `REPOSITORY_SETTINGS_TOKEN`
  secret and revoke its token: nothing reads them now.

## State

- Branch `ci/repo-merge-settings`, pushed. Pull request #367 into
  `develop`. CI: the first run's acceptance job passed with DR-01.4
  passing; this commit records that.

## Update log

- 2026-12-01: GraphQL source for the merge settings, live DR-01.4 test runs
  in CI, secret fallback removed.
- 2026-12-01: #367 opened; its acceptance job read the merge settings
  through GraphQL with the workflow token and DR-01.4 passed.
