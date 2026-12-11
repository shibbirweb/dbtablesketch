# Release workflows design (DR-04)

Written by part 1 on 2026-12-11 from `docs/plans/08-releases.md`, `scripts/version.ts`,
`scripts/ci/workflow-gates.ts`, `scripts/ci/pr-check.ts`, `.github/workflows/ci.yml` and the
SendMock sources listed at the end. Parts 2 to 4 fill the Result line under each workflow.

## Overview

| Workflow file | Name | Trigger | Criteria |
|---|---|---|---|
| `.github/workflows/release-prepare.yml` | Prepare release | `workflow_dispatch` on `develop`: `bump`, `dry_run` | DR-04.1, DR-04.4 |
| `.github/workflows/beta-publish.yml` | Publish beta | `workflow_run` of CI completed on `develop`; `workflow_dispatch` (dry run) | DR-04.2, DR-04.4 |
| `.github/workflows/stable-promote.yml` | Promote stable | `workflow_run` of CI completed on `develop`; `workflow_dispatch` (dry run) | DR-04.3 |
| `.github/workflows/stable-publish.yml` | Publish stable | `workflow_run` of CI completed on `main`; `workflow_dispatch` (dry run) | DR-04.3, DR-04.4 |

The file names and triggers are the ones `08-releases.md` (Workflows) fixes, not the
`prepare-release.yml` the plan README's Parts table names (D4). `release.yml` (binaries,
checksums) and `docker.yml` are Phase 1b (`08-releases.md`, Roadmap placement): nothing is
built or attached to a beta today, so the publish workflows only create the GitHub release.

The flow for the first beta:

1. The owner runs Prepare release on `develop` with `bump: minor` (and `dry_run: false`).
2. It refuses unless CI passed on `develop`'s head and no code scanning alert is open
   (DR-04.4); then it writes `0.1.0-beta.1` into every version copy, pushes
   `release/v0.1.0-beta.1` and opens `chore:[REL-1] release 0.1.0-beta.1` into `develop`
   with the `[Unreleased]` section as its description (DR-04.1).
3. CI runs on that pull request; the owner merges it with a merge commit.
4. The push to `develop` runs CI; when it passes, Publish beta sees an untagged beta version
   in `Cargo.toml` and creates the pre-release `v0.1.0-beta.1` on that commit with the
   `[Unreleased]` section word for word as its body (DR-04.2).
5. `[Unreleased]` stays as it is after a beta (`version.ts changelog` leaves the changelog
   unchanged for a beta, `scripts/version.ts:292`), so later betas carry every change since
   the last stable; a stable dates it.

## Shared rules for all four workflows

- Gate rules (`scripts/ci/workflow-gates.ts:13`, run over every workflow by
  `scripts/ci/workflow-gates.test.ts:30`): no job-level `if` except on the gate, and a
  `passed` job with `if: always()` that `needs` every other job and runs
  `bun scripts/ci/gate.ts` with `NEEDS_JSON: ${{ toJSON(needs) }}`, copied from
  `.github/workflows/ci.yml:390`. SendMock's release workflows use job-level `if` (for
  example `if: github.ref == 'refs/heads/develop'`); here every such condition becomes a step
  condition or a refusal step that fails. These workflows never run on `pull_request`, so
  their jobs never become required checks and `sync-required-checks.ts` has nothing to do.
- Actions pinned to the SHAs `ci.yml` already uses, with the version in a comment:
  `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` and
  `oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0`
  (`bun-version-file: package.json`). No other action is needed: `gh` and `jq` are on the
  Ubuntu runner, and no new tool or dependency is added.
- `permissions: {}` at the top of each workflow; every job lists only what it needs (the
  per-workflow tables below). The gate job gets `contents: read`.
- `defaults: run: shell: bash`, as in `ci.yml`.
- Concurrency: Prepare release uses group `release-prepare`; the three publish workflows
  share `release-publish`; all with `cancel-in-progress: false`, so a release is never cut
  off midway and two publishes never race.
- Checkout with `fetch-depth: 0` wherever versions or tags are read: `version.ts next` and
  `bump` read every `v*` tag (`scripts/version.ts:347`).
- Logic lives in Bun scripts under `scripts/release/`, the YAML stays thin (as in SendMock):
  - `scripts/release/release-decisions.ts`: pure functions, no I/O, fully unit tested.
  - `scripts/release/github-api.ts`: the few REST calls, through `fetch` with the workflow's
    `GITHUB_TOKEN` and `GITHUB_REPOSITORY`.
  - `scripts/release/release.ts`: the command line the workflows call.
- Commits made by a workflow are authored as `MD. Shibbir Ahmed <shibbirweb@gmail.com>`
  (AGENTS.md, Commit identity; SendMock does the same).
- No workflow ever edits a version or the changelog by hand: only `version.ts bump` and
  `version.ts changelog` write them.

## Workflow 1: Prepare release (`release-prepare.yml`)

Trigger:

```yaml
on:
  workflow_dispatch:
    inputs:
      bump:
        description: Kind of release (docs/plans/08-releases.md, Bump choices)
        type: choice
        options: [beta, patch, minor, major, stable]
      dry_run:
        description: Only print the version and the release notes
        type: boolean
        default: true
```

`dry_run` defaults to `true` (as in SendMock), so a stray click publishes nothing.

Jobs: `prepare` and `passed`.

| Job | Permissions | Why |
|---|---|---|
| `prepare` | `contents: write`, `pull-requests: write`, `actions: read`, `security-events: read` | push the release branch and open the pull request (when no `RELEASE_TOKEN`), read CI runs, read code scanning alerts |
| `passed` | `contents: read` | checkout for `gate.ts` |

Steps of `prepare`, in order:

1. **Only from develop** (refusal, DR-04.4 family): fail with
   "Prepare release runs only on develop" when `github.ref != 'refs/heads/develop'`. A step,
   not a job-level `if`, so a run from another branch shows red instead of silently skipped.
2. Checkout (`fetch-depth: 0`, `token: ${{ secrets.RELEASE_TOKEN || github.token }}`), setup
   Bun, `bun install --frozen-lockfile` (needed for step 5's lockfile refresh).
3. **Readiness** (DR-04.4): `bun scripts/release/release.ts readiness`, with
   `GITHUB_TOKEN: ${{ github.token }}`. It fails, listing every blocker, when:
   - the latest `ci.yml` run for `GITHUB_SHA` (develop's head) did not conclude `success`:
     `GET /repos/{repo}/actions/workflows/ci.yml/runs?head_sha=<sha>&per_page=1`; a run
     still in progress or no run at all is a blocker too ("CI on this commit is
     in_progress/missing; a release needs a passing run");
   - any code scanning alert is open on `develop`:
     `GET /repos/{repo}/code-scanning/alerts?state=open&ref=refs/heads/develop&per_page=100`
     (default setup CodeQL; 0 open on 2026-12-11). An API error fails closed (the release
     is refused with the error), never treated as "no alerts";
   - a release is in progress: an open pull request into `develop` whose head starts with
     `release/`, an open `develop` into `main` pull request, or `Cargo.toml` carrying a
     version other than `0.0.0` that has no `v` tag yet (merged but not published).
   It runs in the dry run too, so a dry run shows whether a real run would be refused.
4. **Release number**: `bun scripts/release/release.ts release-number`, which prints one more
   than the number of `v*` tags (SendMock's `findNextReleaseNumber`). No tags today, so the
   first beta is `REL-1`. Chosen over an issue labelled `release` or a stored counter
   because it needs no extra state, is the same on every re-run and is already proven in
   SendMock (D5). `scripts/ci/pr-check.ts:13` already accepts `[REL-n]` tickets.
5. **Write the version and ready the changelog** (DR-04.1), in the runner's checkout only:
   ```bash
   version="$(bun scripts/version.ts bump "$BUMP")"
   bun install --lockfile-only          # bun.lock records each workspace's version
   bun scripts/version.ts changelog     # beta: refuses an empty [Unreleased]; stable: dates it
   bun scripts/release/release.ts release-body "$version" > "$RUNNER_TEMP/release-notes.md"
   ```
   `bump` refuses the cells the bump table refuses (`scripts/version.ts:123`), and
   `changelog` refuses a beta with an empty `[Unreleased]` (`scripts/version.ts:292`).
   `bun install --lockfile-only` keeps `bun.lock`'s workspace `version` fields (for example
   `apps/web` at `bun.lock:25`) equal to the new version: checked on 2026-12-11 that
   `--frozen-lockfile` still passes without it, but a later plain `bun install` would rewrite
   `bun.lock`, leaving a stray diff in every developer's checkout.
6. **Print** (the whole dry run, DR-04.1): write `## <version>` and the notes to
   `$GITHUB_STEP_SUMMARY` and the log, plus `git diff --stat`. With `dry_run` the job ends
   here: every later step has `if: ${{ !inputs.dry_run }}`. Nothing was pushed.
7. **Body size check**: `release.ts release-pull-request <version>` refuses when the notes
   exceed GitHub's pull request body limit (65,536 characters; `[Unreleased]` was 34,262 on
   2026-12-11), because the body must be the section word for word and is never cut (Q2).
8. **Open the release pull request** (DR-04.1), `if: ${{ !inputs.dry_run }}`, with
   `GH_TOKEN: ${{ secrets.RELEASE_TOKEN || github.token }}`:
   ```bash
   plan="$(bun scripts/release/release.ts release-pull-request "$VERSION")"   # JSON title, base, head
   git config user.name "MD. Shibbir Ahmed"
   git config user.email "shibbirweb@gmail.com"
   git switch -c "$head"                       # release/v0.1.0-beta.1
   git commit -am "$title"                     # chore:[REL-1] release 0.1.0-beta.1
   git push origin "$head"
   gh pr create --base develop --head "$head" --title "$title" --body-file "$RUNNER_TEMP/release-notes.md"
   ```
   `develop` is protected (Core Protection ruleset), so the workflow never pushes to it; it
   pushes the `release/vX.Y.Z[-beta.N]` branch `08-releases.md` (Branches) names, not the
   `chore/release-*` the part file suggested (D4). The commit includes every version copy,
   `bun.lock` and, for a stable, `CHANGELOG.md`.
9. **CI on the release pull request** (Q1): a pull request opened with `GITHUB_TOKEN` starts
   no workflow, so the required checks would never report. With the optional
   `RELEASE_TOKEN` secret (a fine-grained token for this repository: Contents and Pull
   requests read and write) the pull request starts CI by itself. Without it the step prints
   a notice: "Close and reopen pull request #n to start CI" (a reopen by a person starts the
   `pull_request` workflows).

Result: (part 2, 2026-12-11) `.github/workflows/release-prepare.yml` and
`scripts/release/release-decisions.ts`, `github-api.ts`, `release.ts`, with 14 tests in
`release-decisions.test.ts` (7 named DR-04.1, 7 named DR-04.4). The workflow follows the
steps above, with these differences:

- Steps 6 and 7 are one step, `print` (no `dry_run` condition): it prints the version and
  notes, then runs `release.ts release-pull-request`, which prints the plan as JSON, writes
  `title`, `base`, `head` to `$GITHUB_OUTPUT` and refuses notes past 65,536 characters. So
  the dry run also shows the pull request title and whether the body would be refused, and
  every step after `print` (only "Open the release pull request") has
  `if: ${{ !inputs.dry_run }}`. Part 4's test: every step after the step with `id: print`.
- `releaseBodyProblem` also refuses empty notes (a stable with an empty `[Unreleased]`).
- Checkout uses `persist-credentials: false` and the default token; the open step pushes with
  `https://x-access-token:$GH_TOKEN@...` (`GH_TOKEN` is `RELEASE_TOKEN` or `github.token`),
  so no token is left in `.git/config` while `bun install` runs.
- CI is read with `event=push` added to the runs query (the push run on develop's head).
  A failed CI or pull request lookup fails the readiness command (fails closed, like code
  scanning).
- Checked by hand on 2026-12-11 with read-only calls: readiness on develop `19a7488` passes;
  on develop's head while CI ran it refuses with "CI on this commit is in_progress"; on an
  unknown commit "CI has not run on this commit". `release-pull-request 0.1.0-beta.1` prints
  `{"title":"chore:[REL-1] release 0.1.0-beta.1","base":"develop","head":"release/v0.1.0-beta.1"}`;
  the notes are 34,262 characters. A trial `bump minor` plus `bun install --lockfile-only`
  changed only the nine version copies and `bun.lock` (reverted).
- The gate rules needed no change for `workflow_dispatch` (`workflow-gates.test.ts` passes
  over the new file); `actionlint` passes.

## Workflow 2: Publish beta (`beta-publish.yml`)

Trigger:

```yaml
on:
  workflow_run:
    workflows: [CI]
    types: [completed]
    branches: [develop]
  workflow_dispatch:   # dry run: prints the decision and the notes, publishes nothing
```

`workflow_run` runs the workflow file from the default branch (`develop`), so it acts only
once merged (D3).

Jobs: `publish` and `passed`.

| Job | Permissions | Why |
|---|---|---|
| `publish` | `contents: write`, `security-events: read` | create the tag and release; read code scanning alerts |
| `passed` | `contents: read` | checkout for `gate.ts` |

Steps of `publish`:

1. **Is this a real publish?** Step `id: trigger` sets `is_publish=true` only when
   `github.event_name == 'workflow_run'`, `github.event.workflow_run.conclusion == 'success'`
   and `github.event.workflow_run.event == 'push'`. A failed or cancelled CI run therefore
   never publishes (DR-04.4, CI red). A `workflow_dispatch` run is the dry run.
2. Checkout `ref: ${{ github.event.workflow_run.head_sha || github.sha }}`, `fetch-depth: 0`;
   setup Bun.
3. **Decide**: `bun scripts/release/release.ts decide beta-publish` writes `should_act`,
   `version`, `tag_name` to `$GITHUB_OUTPUT` (SendMock's `decidePublication`): acts only when
   `Cargo.toml` carries a beta version (`X.Y.Z-beta.N`) whose `vX.Y.Z-beta.N` tag does not
   exist. `0.0.0`, a stable version or an existing tag means "nothing to publish", so every
   push to `develop` and every re-run is safe.
4. **Code scanning** (DR-04.4), when `should_act`: `release.ts code-scanning` fails when an
   alert is open on `develop` (same call and fail-closed rule as Prepare release). An alert
   that appeared between Prepare release and the merge holds the beta back; once it is
   fixed, the fix's push to `develop` runs CI and this workflow publishes the same version.
5. **Notes**: `release.ts release-body "$VERSION" > "$RUNNER_TEMP/release-notes.md"`, which
   for a beta is `version.ts notes` (the `[Unreleased]` body, `scripts/version.ts:275`).
   Printed to the step summary in every run, dry or real.
6. **Publish** (DR-04.2), only when `is_publish` and `should_act`:
   ```bash
   gh release view "$TAG_NAME" > /dev/null 2>&1 || gh release create "$TAG_NAME" \
     --prerelease --target "$COMMIT_SHA" --title "DBTableSketch $VERSION" \
     --notes-file "$RUNNER_TEMP/release-notes.md"
   ```
   with `GH_TOKEN: ${{ github.token }}`. `gh release create` makes the tag on the commit CI
   passed on. No draft step: SendMock drafts first because `release.yml` attaches binaries
   before publishing; with nothing to attach until Phase 1b, publishing at once is simpler.
7. **Word for word check** (DR-04.2): `gh release view "$TAG_NAME" --json body --jq .body >
   "$RUNNER_TEMP/published-body.md"`, then `release.ts check-release-body "$VERSION"
   "$RUNNER_TEMP/published-body.md"` fails listing each differing line (SendMock's
   `findReleaseBodyDifferences`: compares after normalizing line ends and trailing spaces).

Result: (part 3, 2026-12-11) `.github/workflows/beta-publish.yml`, with
`decidePublication`, `decidePublishRun`, `findCodeScanningBlockers` and
`findReleaseBodyDifferences` in `release-decisions.ts` and the commands `publish-trigger`,
`decide`, `code-scanning <branch>` and `check-release-body <version> <file>` in `release.ts`;
tests named DR-04.2 (5) and DR-04.4 (4) in `release-decisions.test.ts`. Differences from the
steps above:

- Checkout and setup Bun come first, then step 1 (`id: trigger`) runs
  `release.ts publish-trigger`: the pure `decidePublishRun` reads `GITHUB_EVENT_NAME`,
  `CI_CONCLUSION` and `CI_EVENT` (the last two from `github.event.workflow_run`) and writes
  `is_publish`, so the publish gate is unit tested (DR-04.4) instead of a shell condition.
  Part 4's workflow test: the publish and body check steps have
  `if: ${{ steps.trigger.outputs.is_publish == 'true' && steps.decision.outputs.should_act == 'true' }}`.
- `findCodeScanningBlockers` was taken out of `findReleaseBlockers`, so Prepare release and
  the publish workflows word code scanning refusals the same way.
- The code scanning and notes steps (`id: print`) run when `should_act`, in the dry run too.
- `decide` always writes `should_act`, `version` and `tag_name` (empty when not acting), and
  `decidePublication` returns `{ shouldAct: false, reason }` for a text that is no version.
- `gh` gets `GH_REPO` as well as `GH_TOKEN`; checkout has `persist-credentials: false`.
- No `bun install`: `scripts/release/` and `scripts/version.ts` import only Node built-ins.
- No `dry_run` input (D9): a run by hand is always the dry run.
- Checked by hand on 2026-12-11: `decide` for each workflow on `0.0.0` prints "No release has
  been prepared yet"; `publish-trigger` prints the dry run and the failed CI reasons;
  `check-release-body 0.1.0-beta.1` passes on `release-body`'s own output and lists the
  added line after one more line; read-only `code-scanning develop` and `code-scanning main`
  report no open alert. `actionlint` passes on the four release workflows.


## Workflow 3: Promote stable (`stable-promote.yml`)

Trigger: as Publish beta (`workflow_run` of CI on `develop`, plus `workflow_dispatch` as the
dry run).

Jobs: `promote` and `passed`.

| Job | Permissions | Why |
|---|---|---|
| `promote` | `contents: read`, `pull-requests: write` | open the `develop` to `main` pull request |
| `passed` | `contents: read` | checkout for `gate.ts` |

Steps of `promote`:

1. `trigger` step as in Publish beta (`is_publish` only for a successful CI run on a push).
2. Checkout the CI run's head (`fetch-depth: 0`), setup Bun.
3. `release.ts decide stable-promote`: acts only when `Cargo.toml` on `develop` carries a
   stable version (`X.Y.Z`) with no `vX.Y.Z` tag, which happens only after a stable release
   pull request from Prepare release (`bump: stable`) was merged.
4. `release.ts promote-pull-request "$VERSION"` prints the plan: title
   `chore:[REL-N] promote X.Y.Z to main`, base `main`, head `develop`. Printed in every run.
5. Open it, only when `is_publish` and `should_act`, unless one is already open
   (`gh pr list --base main --head develop --state open`); body: "Merge with a merge commit,
   never squash, so main and develop share history. Merging publishes X.Y.Z."
   `GH_TOKEN: ${{ secrets.RELEASE_TOKEN || github.token }}` (Q1 applies here too).

No stable is published in Phase 1 (DR-04.3); the dry run proves the decision and the plan.

Result: (part 3, 2026-12-11) `.github/workflows/stable-promote.yml`, with
`planPromotePullRequest` in `release-decisions.ts` (refuses a beta version) and
`promote-pull-request <version>` in `release.ts` (prints the plan as JSON and writes `title`,
`base`, `head` to `$GITHUB_OUTPUT`); tests named DR-04.3 (4). Differences: the same
`publish-trigger` step as Publish beta (step 1); the plan is printed by a step `id: print`
when `should_act`, and the open step takes its title and branches from it and also gets the
`RELEASE_TOKEN` notice that Prepare release prints. No `dry_run` input (D9). Checked by hand:
`promote-pull-request 0.1.0` prints
`{"title":"chore:[REL-1] promote 0.1.0 to main","base":"main","head":"develop"}`.


## Workflow 4: Publish stable (`stable-publish.yml`)

Trigger: `workflow_run` of CI completed on `main`, plus `workflow_dispatch` as the dry run.
CI already runs on pushes to `main` (`.github/workflows/ci.yml:12`).

Jobs: `publish` and `passed`, permissions as Publish beta.

Steps: as Publish beta, with `decide stable-publish` (a stable version with no tag), the
code scanning check reading alerts on `refs/heads/main`, the body from
`version.ts notes X.Y.Z` (the dated section), and
`gh release create "$TAG_NAME" --latest --target "$COMMIT_SHA" --title "DBTableSketch $VERSION"`
(no `--prerelease`), followed by the word for word check.

No stable is published in Phase 1 (DR-04.3).

Result: (part 3, 2026-12-11) `.github/workflows/stable-publish.yml`, Publish beta's file with
`decide stable-publish`, `code-scanning main`, `--latest` in place of `--prerelease`, and
`branches: [main]`; the notes come from the same `release-body` command, which reads the dated
section for a stable version. The DR-04.3 tests cover its decision. No `dry_run` input (D9).


## Criteria map

| Criterion | Where it is met | How it is tested |
|---|---|---|
| DR-04.1 | Prepare release steps 4 to 8 | Unit tests on `planReleasePullRequest` (no tags and `minor` give title `chore:[REL-1] release 0.1.0-beta.1`, base `develop`, head `release/v0.1.0-beta.1`), `findNextReleaseNumber`, the release body for a beta being `[Unreleased]` as it is, the body size refusal; workflow tests that every step after Print has `if: ${{ !inputs.dry_run }}`. After the merge the adviser runs it with `dry_run` (D3) |
| DR-04.2 | Publish beta steps 3, 5, 6 and 7 | Unit tests on `decidePublication` (an untagged beta acts; `0.0.0`, a stable or an existing tag do not), the release body word for word, `findReleaseBodyDifferences`; workflow tests that the publish step needs `is_publish` and `should_act` and uses `--prerelease`. Ticked only after the owner's first beta |
| DR-04.3 | Promote stable and Publish stable | Unit tests on `decidePublication` for `stable-promote` and `stable-publish`, `planPromotePullRequest`; workflow tests that `workflow_dispatch` never reaches the publish or pull request step; a dispatch dry run of both after the merge (D3) |
| DR-04.4 | Prepare release step 3; Publish beta and Publish stable steps 1 and 4 | Unit tests on `findReleaseBlockers` (CI `failure`, `cancelled`, in progress and missing each refuse; an open alert refuses; an alert API error refuses; all clear passes) and on the publish gate (CI conclusion other than `success` never publishes) |

## For part 2 (Prepare release)

Files:

- `scripts/release/release-decisions.ts` with:
  - `findNextReleaseNumber(existingTagNames: string[]): number`
  - `planReleasePullRequest(version: string, releaseNumber: number): ReleasePullRequest`
    (`{ title, base: "develop", head: "release/v<version>" }`)
  - `type ReleaseReadiness = { ciConclusion: string | null; openReleasePullRequestNumbers: number[]; codeScanningAlerts: string[]; codeScanningProblem: string | null; unpublishedVersion: string | null }`
  - `findReleaseBlockers(readiness: ReleaseReadiness): string[]`
  - `findUnpublishedVersion(versionInCode: string, existingTagNames: string[]): string | null`
  - `readReleaseBody(changelog: string, version: string): string` (beta: `releaseNotes(changelog)`;
    stable: `releaseNotes(changelog, version)`; imports from `../version`)
  - `pullRequestBodyLimit = 65536` and `releaseBodyProblem(body: string): string | null`
- `scripts/release/github-api.ts`: `fetchGitHubJson`, `fetchCiConclusion(commitSha)`,
  `fetchOpenReleasePullRequestNumbers()` (heads `release/*` into `develop`, and `develop`
  into `main`), `fetchCodeScanningAlerts(branchName)` (fail closed, returns the problem).
- `scripts/release/release.ts`: commands `readiness`, `release-number`,
  `release-body <version>`, `release-pull-request <version>` (JSON plus `$GITHUB_OUTPUT`).
- `scripts/release/release-decisions.test.ts`: tests named `DR-04.1 ...` and `DR-04.4 ...`
  per the Criteria map.
- `.github/workflows/release-prepare.yml` per Workflow 1, with the `passed` gate.

Checks: `bun test scripts/release scripts/ci/workflow-gates.test.ts`, `bun run check`,
`bun scripts/ci/no-em-dash.ts`.

## For part 3 (publish and stable)

Files:

- `scripts/release/release-decisions.ts` adds:
  - `type PublicationWorkflow = "beta-publish" | "stable-promote" | "stable-publish"`
  - `decidePublication(publicationWorkflow, versionInCode, existingTagNames): PublicationDecision`
  - `findReleaseBodyDifferences(expectedBody: string, publishedBody: string): string[]`
  - `planPromotePullRequest(version: string, releaseNumber: number): ReleasePullRequest`
- `scripts/release/release.ts` adds: `decide <workflow>`, `code-scanning <branch>`,
  `check-release-body <version> <file>`, `promote-pull-request <version>`.
- Tests named `DR-04.2 ...` (decision, body word for word) and `DR-04.3 ...` (stable
  decisions, promote plan) in `release-decisions.test.ts`.
- `.github/workflows/beta-publish.yml`, `stable-promote.yml`, `stable-publish.yml` per
  Workflows 2 to 4, each with the `passed` gate.

Checks as part 2.

## For part 4 (checks and ready)

- `scripts/release/release-workflows.test.ts` (parsed with `Bun.YAML.parse`, as
  `scripts/ci/website-workflow.test.ts` does), tests named with the criteria:
  - every `uses:` in the four files is a 40-character SHA with a `# vX` comment;
  - top-level `permissions` is `{}` and each job has the permissions in this file's tables,
    nothing more;
  - DR-04.1: Prepare release has `bump` (the five choices) and `dry_run` (default `true`),
    and every step after Print is conditioned on `!inputs.dry_run`;
  - DR-04.4: the readiness step runs before any write step, without a `dry_run` condition;
  - DR-04.2 and DR-04.3: the publish and pull request steps need `is_publish` and
    `should_act`; `is_publish` needs `workflow_run`, conclusion `success` and event `push`;
    beta uses `--prerelease`, stable `--latest`;
  - concurrency groups as in Shared rules.
- `bun test scripts/ci/workflow-gates.test.ts` passes over the four new files (no change
  needed there: it reads every workflow).
- Docs: `docs/plans/08-releases.md` Workflows table (the publish triggers, `RELEASE_TOKEN`,
  the `release/v*` branch, nothing attached until Phase 1b), `docs/plans/README.md` only if a
  doc is added. `CHANGELOG.md`: no line (CI only, nothing users see).
- Handoff: the owner's steps for the first beta (set `RELEASE_TOKEN` or plan to reopen the
  pull request; run Prepare release with `dry_run`, then `bump: minor` for real; merge the
  pull request; check the pre-release body), and the dry runs the adviser starts after the
  merge (D3).

## Questions

- Q1: CI on the release and promote pull requests. A pull request opened with
  `GITHUB_TOKEN` starts no workflow, and the ruleset needs every check. Options: (a) an
  optional `RELEASE_TOKEN` secret (fine-grained, this repository, Contents and Pull requests
  read and write), falling back to `github.token` with a notice to close and reopen the pull
  request; (b) require the token and refuse without it; (c) a GitHub App. Recommended: (a),
  as in SendMock; the owner adds the secret before the first beta or reopens the pull
  request once. Taken as D6.
- Q2: `[Unreleased]` past 65,536 characters. A pull request body cannot hold it, and the
  body must be the section word for word. Options: (a) refuse with a message naming the
  size; (b) put the notes in a file in the pull request and link it. Recommended: (a); the
  section is 34,262 characters today, and the release body itself (limit 125,000) is
  unaffected. Taken as D7.
- Q3: Dependabot pull requests. SendMock also refuses a release while one is open. DR-04.4
  names only CI and code scanning, and here Dependabot pull requests are redone as `chore/*`
  pull requests and closed. Recommended: not a blocker. Taken as D8.

## Sources

- SendMock, branch `develop`, read 2026-12-11 through `gh api`:
  `.github/workflows/release-prepare.yml`, `beta-publish.yml`, `stable-promote.yml`,
  `stable-publish.yml`; `scripts/release/release.ts`, `release-decisions.ts`,
  `github-api.ts`, `security-items.ts`; `scripts/release-readiness.ts`
  (`https://github.com/shibbirweb/sendmock`).
- What differs here: no job-level `if` (gate rules); a `passed` gate in each workflow; no
  `release.yml`, Docker, Homebrew or draft step (Phase 1b); no Dependabot blockers (D8);
  `bun install --lockfile-only` after the bump; `version.ts` is one file
  (`scripts/version.ts`), not SendMock's `scripts/version/` folder, and `bump` takes no
  `--pull-requests` list; the publish workflows also check code scanning before publishing;
  `workflow_dispatch` on the publish workflows is a dry run only.
- GitHub limits (verify when a body nears them): pull request body 65,536 characters,
  release body 125,000 characters; a pull request opened with `GITHUB_TOKEN` starts no
  workflow run (GitHub Actions docs, "Triggering a workflow from a workflow").
