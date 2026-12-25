# Task plans

One plan folder per feature or fix in progress, `docs/plans/tasks/<feature>/`,
written with the owner's split-plan-skill (`.claude/skills/split-plan-skill/`)
in its **delivery mode** (`references/delivery-mode.md`): one branch per
plan, a Model per part, a `## Code` section the adviser writes just before
each part, and the plan archived when done. Every plan here uses the mode
**with sync**: a draft pull request, **CI on every part** and **part
issues**. These are standing decisions, so the planner does not ask them
again (owner, 2026-12-05 and 2026-12-06). When a task's pull request merges,
the adviser folds it into `PROGRESS.md` and moves the folder to
`docs/plans/archive/<feature>/` (AGENTS.md, Small parts, one session each).

The skill and the mode file cover the plan format, the Code sections, the
Model choice, the runner and adviser steps and the checks. This file only
adds what is particular to this project. The validator must print `OK`
before the first part and after every change to the plan:

```
bun .claude/skills/split-plan-skill/scripts/validate_plan.js docs/plans/tasks/<feature>
```

## Plan folder

What this project puts in the mode's blocks:

- **Base** also has a Worktree row (`worktrees/<feature>`) and an
  Issues and criteria row (the feature issues and criterion IDs, with the
  file in `docs/plans/acceptance/`). Branch: `feat/*` or `fix/*` from
  `origin/develop`. Commits: `<type>:[#N] summary`, `#N` the feature issue.
  CI: every part.
- **Rules for every part** says `Follow docs/plans/tasks/README.md, Every
  part session`, plus only what this task adds (for a canvas task, preview
  parity and the shared `sides` loop).
- **Parts**: part issues are GitHub sub-issues with the label `part`.
  `sonnet` only for mechanical parts, `opus` for preview parity, canvas
  behavior, speed and anything subtle (owner, 2026-12-05).
- The start line is
  `Continue <feature> part N from docs/plans/tasks/<feature>/README.md.`

## Every part session

On top of the skill's runner steps:

1. Read files with `grep -n` and line ranges rather than whole folders;
   keep test output short (`--reporter=dot`, `| tail -40`). Temp files go
   in `~/prefetch/dbtablesketch/<feature>/` (owner, 2026-12-04), never
   `/tmp`. Run `bun install` after a pull that changed `bun.lock`.
2. Local checks: the part's unit tests (vitest, `bun test`) and
   `bun run check`; `cargo test` then `cargo clean` only when Rust changed.
   Never run Playwright on the laptop (owner, 2026-12-04): write the e2e
   and performance tests, and CI runs them in its shards. New e2e tests go
   in a small spec file of their own per feature (`<area>-<feature>.spec.ts`,
   pixel comparisons in `design-parity-<feature>.spec.ts`); each test
   stands alone (AGENTS.md, Small e2e files).
3. Name the criterion in each test title (`test("CV-20.1 ...")`), add a
   CHANGELOG.md line under Unreleased if users would notice the change, and
   leave `docs/wiki/` alone unless the plan is about it. Never edit `PROGRESS.md` or tick
   acceptance criteria.
4. Commits are authored as `MD. Shibbir Ahmed <shibbirweb@gmail.com>`,
   with no AI references or trailers and no em-dash.
5. Read a failing CI job with `gh run view --job <id> --log-failed`. The
   last part waits for every check (performance and CodeQL too), writes
   the pull request description (test plan as plain bullets, the criteria
   now fully tested) and runs `gh pr ready <n>`.

## The adviser

On top of the skill's adviser steps:

1. Creates the worktree
   (`git worktree add worktrees/<feature> -b <branch> origin/develop`,
   `bun install`, the local settings) and writes the plan in it.
2. Runs each part with `~/.local/bin/orca-run-part <worktree> <feature> <N> <model>`,
   which waits for the session to end its turn and prints its end report
   line. It never polls or reads a running tab. A failed check goes back
   to the same tab (`orca terminal send`); a lost runner or known flake is
   re-run with `gh run rerun --failed`. It closes the tab before the next
   part.
3. Merges once every check passes, with
   `gh pr merge <n> --merge --match-head-commit <sha> --subject "<title>" --body "" --author-email shibbirweb@gmail.com`,
   ticks the criteria
   the tests now cover, folds the task into `PROGRESS.md`, moves the plan
   folder to `docs/plans/archive/<feature>/` with a line in its index, then
   the owner starts a fresh adviser session.
