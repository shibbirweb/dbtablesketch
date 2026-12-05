# Task plans

One plan folder per feature or fix in progress, `docs/plans/tasks/<feature>/`,
written with the owner's split-plan-skill (`.claude/skills/split-plan-skill/`,
owner, 2026-12-05). The adviser commits it as the first commit of the task's
branch and keeps it until the task is fully done: when it folds the task
into `PROGRESS.md` after the pull request merges, it moves the folder to
`docs/plans/archive/<feature>/` (owner, 2026-12-05), so every finished
plan stays on record (AGENTS.md, Small parts, one session each).

## Plan folder

Start from the skill's templates (`assets/readme-template.md`,
`assets/part-template.md`) and keep their headings. The validator must print
`OK` before the first part and after every change to the plan:

```
bun .claude/skills/split-plan-skill/scripts/validate_plan.js docs/plans/tasks/<feature>
```

What this project adds to the templates:

- **Base** names the worktree (`worktrees/<feature>`), the branch (one for
  every part), the draft pull request, the issue, the criteria and the
  commit format (`<type>:[#N] summary`). The base is the task branch: each
  part starts with `git pull` (and `bun install` if `bun.lock` changed).
- **Rules for every part** says `Follow docs/plans/tasks/README.md, Every
  part session`, plus only what this task adds.
- **Shared result files** is usually "None: the output is the code and its
  tests."
- **Parts** has a Model column after File (`opus` or `sonnet`) and an
  Issue column: every part is a GitHub sub-issue (label `part`, title
  `<Task> part N: <title>`) under the feature issue it serves, so progress
  is tracked from the issues too (owner, 2026-12-05).
  - `sonnet` only for mechanical parts with exact steps and a checkable
    Done when: tests from listed steps, type lists, renames, tooltips,
    wiring a finished component.
  - `opus` for preview parity, canvas behavior, speed and anything subtle.
  - The adviser plans and reviews on Opus, and a CI fix goes back to the
    part's own session.
- **Every part file has a `## Code` section** between Known facts and
  Steps (owner, 2026-12-05): the exact files to create or change, every
  new name (files, functions, props, state fields, CSS classes, test
  titles), pseudocode or code for the logic, and the existing pattern to
  copy with `path:line`. The part session only types and tests; it
  decides nothing about naming, structure or style. The adviser writes
  each part's Code section just before starting that part, from the code
  as the earlier parts left it, and commits it between parts.
- 3 to 12 parts, each one output (one or two criteria, a few named files).
  The last part checks every check and marks the pull request ready.
- The start line is
  `Continue <feature> part N from docs/plans/tasks/<feature>/README.md.`

## Every part session

On top of the skill's `references/running-a-part.md`:

1. Stay on the branch checked out in the worktree. Read files with
   `grep -n` and line ranges rather than whole folders; keep test output
   short (`--reporter=dot`, `| tail -40`). Temp files go in
   `~/prefetch/dbtablesketch/<feature>/` (owner, 2026-12-04), never `/tmp`.
2. Run the part's unit tests (vitest, `bun test`) and `bun run check`.
   Never run Playwright on the laptop (owner, 2026-12-04): write the e2e
   and performance tests, and CI runs them. New e2e tests go in a small
   spec file of their own per feature (`<area>-<feature>.spec.ts`, pixel
   comparisons in `design-parity-<feature>.spec.ts`); each test stands
   alone (AGENTS.md, Small e2e files).
3. Add a CHANGELOG.md line under Unreleased if users would notice the
   change. No `docs/wiki/` changes before 1.0.0. Never edit `PROGRESS.md`
   or tick acceptance criteria (ticking your part in Status is expected).
4. Tick the part in Status and rewrite Handoff, then commit (authored as
   `MD. Shibbir Ahmed <shibbirweb@gmail.com>`, no AI references or
   trailers, no em-dash) and push to the task's branch.
5. Wait for CI on that commit (`gh pr checks <n> --watch`), read a failing
   job's log (`gh run view --job <id> --log-failed`), fix what this part
   broke and push again, in this same session. A failure this part did not
   cause goes into Handoff instead.
6. The last part also waits for every check (performance and CodeQL too),
   writes the pull request description (test plan as plain bullets, the
   criteria now fully tested) and marks it ready with `gh pr ready <n>`.
7. End with one line: `Part N done: <one fact>`, or
   `Part N blocked: <reason>` for a question the owner must answer (write
   it under Open questions in Handoff too).

## The adviser

1. Creates the worktree
   (`git worktree add worktrees/<feature> -b <branch> origin/develop`,
   `bun install`, the local settings), writes the plan, creates the part
   sub-issues, validates the plan, commits and pushes it, and opens the
   draft pull request.
2. Runs each part with `~/.local/bin/orca-run-part <worktree> <feature> <N> <model>`,
   which waits for the session to end its turn and prints its end report
   line. It never polls or reads a running tab.
3. Checks the part from the files: Status, Handoff, the part's commits
   and CI on its head commit. It sends a failed check back to the same tab
   (`orca terminal send`), re-runs a lost runner or known flake with
   `gh run rerun --failed`, closes the part's issue with a comment (the
   end report line, the commit, CI), closes the tab, and starts the next
   part.
4. Merges once every check passes, folds the task into `PROGRESS.md`,
   moves the plan folder to `docs/plans/archive/<feature>/`, then the
   owner starts a fresh adviser session.
