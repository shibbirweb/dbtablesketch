# Part 1: Dependabot title and sign-off

## Goal

The `pr` check passes Dependabot's pull requests: their title in the `chore:[#310]: ...` form and the `Signed-off-by: dependabot[bot] <support@github.com>` line on their commits (D2), with tests naming DR-02.5. Then the pull request is ready.

## Read first

- `README.md` (rules, D2) and Handoff.
- `scripts/ci/pr-check.ts` (107 lines) and `scripts/ci/pr-check.test.ts` (91 lines).
- `.github/workflows/ci.yml` lines 114 to 136 (the `pr` job).

## Known facts

- Checked 2026-12-10 on `976727d`: `formatProblem(line, author = "")` accepts `dependabotPattern` only when `author === "dependabot[bot]"` (`pr-check.ts:33` to `:44`); `pullRequestProblems` calls it for the title with no author (`:57`), so a Dependabot title always fails. Commits get `commit.author` from `git log --format=%an`, which is `dependabot[bot]` for Dependabot's commits.
- The first attribution rule, `/^[A-Za-z-]+-by:\s.*<[^>]*>\s*$/im` (`:20`), refuses every `...-by: name <address>` line, so Dependabot's `Signed-off-by: dependabot[bot] <support@github.com>` fails each of its commits.
- #491's title: `chore:[#310]: bump actions/setup-node from 7.1.0 to 7.2.0 in the github-actions group`; its author login is `app/dependabot` in `gh`, `dependabot[bot]` in `github.event.pull_request.user.login`.
- The `pr` job passes `PR_TITLE`, `PR_BODY`, `BASE_SHA`, `HEAD_SHA` (`ci.yml:131` to `:135`).

## Code

- Files:
  - `scripts/ci/pr-check.ts`:
    - `PullRequest` gets `author: string`; `pullRequestProblems` calls `formatProblem(pullRequest.title, pullRequest.author)`.
    - New `const dependabotSignOff = /^Signed-off-by: dependabot\[bot\] <support@github\.com>\s*$/gm;` and in the commit loop: `const checkedMessage = commit.author === "dependabot[bot]" ? commit.message.replace(dependabotSignOff, "") : commit.message;` then `attributionProblems(checkedMessage)`.
    - The `import.meta.main` block reads `author: process.env.PR_AUTHOR ?? ""`. Update the file's top comment (`PR_AUTHOR=...`) and add one line explaining D2.
  - `.github/workflows/ci.yml`, the `pr` job's env: `PR_AUTHOR: ${{ github.event.pull_request.user.login }}`.
  - `scripts/ci/pr-check.test.ts`, new tests (each existing test stays as it is; give `author: "someone"` to existing `PullRequest` literals that now need it):
    - `DR-02.5 a Dependabot pull request's colon title passes only when Dependabot opened it` (`pullRequestProblems` with author `dependabot[bot]` and the #491 title passes; the same with author `someone` fails on the title)
    - `DR-02.5 Dependabot's sign-off passes only on Dependabot's commits` (a commit by `dependabot[bot]` ending in the sign-off line passes; the same message by `someone` fails)
    - `DR-02.5 a Dependabot commit is still checked for other trailers` (a `dependabot[bot]` commit with the sign-off and a `Co-Authored-By: Someone <someone@example.com>` line fails)
- Pattern to copy: the existing tests in `pr-check.test.ts` (around `:39` and `:82`).
- Local checks: `bun test scripts/ci/pr-check.test.ts`, `bun test scripts/ci/workflow-gates.test.ts` (the workflow changed), `bun run check`.

## Steps

1. `git pull` on `ci/pr-check-dependabot`.
2. Follow the Code section; run the local checks.
3. Commit (`ci:[#515] the pr check accepts Dependabot's title and sign-off`), push, wait for every check on the commit and fix what this part broke.
4. Tick this part in Status, rewrite Handoff, commit and push; wait for CI again.
5. Write the pull request description (what was refused and why, D2 in one line, `Part of #515`, a test plan of plain bullets) with `gh pr edit <n> --body-file ~/prefetch/dbtablesketch/pr-check-dependabot/pull-request.md`, then `gh pr ready <n>` (the number is in Base).

## Done when

- The three new DR-02.5 tests pass and every old one still does.
- Every check on the head commit passes; the pull request is ready.

## Review before ending

- `git diff origin/develop -- scripts/ci/pr-check.ts` changes only the title's author, the sign-off removal and the comments.
- Tick this part in README Status and rewrite README Handoff.
