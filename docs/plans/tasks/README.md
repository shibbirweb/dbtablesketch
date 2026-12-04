# Task files

One file per feature or fix in progress, `<feature>.md`, committed by the
adviser as the first commit of the task's branch and deleted when the
adviser folds it into `PROGRESS.md` after the task's pull request merges
(AGENTS.md, Small parts, one session each). Each part is done by one fresh
session on that same branch; only the last part opens the pull request, so
`develop` never gets a half-done feature.

A part session is started with: `Do the next open part in
docs/plans/tasks/<feature>.md.` It reads this README, the task file's
header, the first part whose status is Open, and Handoff. Nothing else
unless the part names it.

## Format

```markdown
# <Feature or fix>

Issue: #N. Criteria: <IDs>. Worktree: worktrees/<name>.
Branch: <type>/<name> (one branch for every part).
Pull request title: `<type>:[#N] summary`, opened by the last part.
Commits: `<type>:[#N] summary`. E2E_PORT: <port>.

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
   `| tail -40`). Temp files outside the repository (downloads, Docker
   images saved to disk, CI artifacts, scratch scripts, logs) go in
   `~/prefetch/dbtablesketch/<feature>/` (owner, 2026-12-04), never in
   `/tmp`; sessions cannot delete folders, so the owner clears it.
3. Run the part's tests and `bun run check`. Playwright needs Node 20 or
   newer (the system Node is 16); first run
   `export PATH="$HOME/Library/Application Support/Herd/config/nvm/versions/node/v26.13.1/bin:$PATH"`
   (or `~/.nvm/versions/node/v24.19.0/bin`), then use the task's `E2E_PORT`
   and at most 2 workers. Extra arguments go straight after the script
   name: `bun run test:performance -g "PF-01.5"`.
4. In the task file: set the part's status to Done,
   rewrite Handoff, add a log line. Add a CHANGELOG.md line under
   Unreleased if users would notice the change. No `docs/wiki/` changes
   before 1.0.0. Never edit `PROGRESS.md` or tick criteria.
5. Commit (authored as `MD. Shibbir Ahmed <shibbirweb@gmail.com>`, no AI
   references or trailers, no em-dash) and push to the task's branch. Do
   not open a pull request unless this is the last Open part.
6. The last part also runs the heavy suites the task file names, then
   opens the pull request into `develop` (title from the task file's
   header, test plan as plain bullets; if a pull request is already open,
   `gh pr ready <n>` instead) and ends with its number. Do not wait for CI.
7. If the part is too big, finish a clean first half, split the rest into
   a new Open part right after it, and say so in Handoff.
8. If something needs the owner's decision, write the question in Handoff,
   leave the part Open, commit nothing else, and end with the question.
