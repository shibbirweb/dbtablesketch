# Task files

One file per feature or fix in progress, `<feature>.md`, committed by the
adviser as the first commit of the task's branch and deleted when the
adviser folds it into `PROGRESS.md` after the task's pull request merges
(AGENTS.md, Small parts, one session each). Each part is done by one fresh
session on that same branch. The adviser opens the task's pull request as a
draft when it creates the branch, so CI runs on every part's push; the
last part marks it ready, so `develop` never gets a half-done feature.

A part session is started with: `Do the next open part in
docs/plans/tasks/<feature>.md.` It reads this README, the task file's
header, the first part whose status is Open, and Handoff. Nothing else
unless the part names it.

## Format

```markdown
# <Feature or fix>

Issue: #N. Criteria: <IDs>. Worktree: worktrees/<name>.
Branch: <type>/<name> (one branch for every part).
Pull request: #<n>, `<type>:[#N] summary` (a draft the adviser opens; the last part marks it ready).
Commits: `<type>:[#N] summary`.

Rules for every part: <only what this feature adds to AGENTS.md>

## Part 1: <title>

Status: Open | Done

Read: <files, with line ranges or grep terms where they help>
Do: <the change, small enough for one short session>
Tests: <the exact commands to run, nothing heavier>
Done when: <checkable result>

## Part 2: ...

## Handoff

<Rewritten by every part for the next one: what changed, what was found,
numbers, decisions, what the next part should know. Short.>

## Log

- <date> Part <k>: <one line>
```

## Every part session

1. Stay on the branch checked out in the worktree (the task's branch):
   `git pull`, then `bun install` if `bun.lock` changed.
2. Do only that part. Read the named files with `grep -n` and line ranges
   rather than whole folders; keep test output short (`--reporter=dot`,
   `| tail -40`). Temp files outside the repository (downloads, CI
   artifacts, scratch scripts, logs) go in
   `~/prefetch/dbtablesketch/<feature>/` (owner, 2026-12-04), never in
   `/tmp`; sessions cannot delete folders, so the owner clears it.
3. Run the part's unit tests (vitest, `bun test`) and `bun run check`.
   Never run Playwright on the laptop (owner, 2026-12-04: it hung the
   machine): write the e2e and performance tests, and CI runs them after
   the push (step 5). New e2e tests go in a small spec file of their own
   per feature (`<area>-<feature>.spec.ts`, pixel comparisons in
   `design-parity-<feature>.spec.ts`), never appended to a large file;
   each test stands alone, since CI's shards split by test (AGENTS.md,
   Small e2e files).
4. In the task file: set the part's status to Done,
   rewrite Handoff, add a log line. Add a CHANGELOG.md line under
   Unreleased if users would notice the change. No `docs/wiki/` changes
   before 1.0.0. Never edit `PROGRESS.md` or tick criteria.
5. Commit (authored as `MD. Shibbir Ahmed <shibbirweb@gmail.com>`, no AI
   references or trailers, no em-dash) and push to the task's branch.
   Then wait for the e2e shards on that commit
   (`gh pr checks <n> --watch`, the pull request named in the task file),
   read a failing shard's log (`gh run view --job <id> --log-failed`), fix
   what this part broke, and push again. A failure this part did not cause
   goes into Handoff instead.
6. The last part also waits for every check (performance and CodeQL
   too), writes the pull request description (test plan as plain bullets,
   the criteria now fully tested), marks it ready with `gh pr ready <n>`
   and ends with its number.
7. If the part is too big, finish a clean first half, split the rest into
   a new Open part right after it, and say so in Handoff.
8. If something needs the owner's decision, write the question in Handoff,
   leave the part Open, commit nothing else, and end with the question.
