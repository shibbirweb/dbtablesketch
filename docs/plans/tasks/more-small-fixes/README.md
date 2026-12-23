# more-small-fixes Small fixes after the imports and SQL Server (#926)

Four faults found while building other tasks: a default that casts to an enum keeps the enum's old name when an import renames it, the server's binary tests now and then find their port in use, WS-02.3 failed once with the page not scrolled, and SQLite's export writes a table without columns.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue more-small-fixes part N from docs/plans/tasks/more-small-fixes/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/more-small-fixes` | 2026-12-23 |
| Branch | `fix/more-small-fixes` from `origin/develop` at `347676a6`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#926] summary` | 2026-12-23 |
| Pull request | #930 (draft; part 3 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #926; part sub-issues #927 to #929 (label `part`) | 2026-12-23 |
| Criteria | none new; IM-11.2, SV-01.1, WS-02.3 and EX-02.2 keep their tests | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/more-small-fixes`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, WS-02.3 and a server test whose port is in use (until part 2), an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/sqlserver-dialect` (`export/sql/`, `import/sql/`, the dialect lists of the app, the website's facts). Stay out of those until part 3. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together, with the same result on the shared fixtures. Rust tests carry `// AC: <id>` directly above the test function.
- The design preview is not changed.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/more-small-fixes/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-defaults-that-name-a-renamed-enum.md` | opus | #927 | A default's cast follows its enum's new name, in both cores |
| 2 | `part-02-two-tests-that-fail-now-and-then.md` | opus | #928 | The binary tests start on another port when theirs is taken; WS-02.3's cause found and fixed |
| 3 | `part-03-tables-without-columns-on-sqlite.md` | opus | #929 | SQLite's export leaves such a table out with a line, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [ ] Part 1 Defaults that name a renamed enum
- [ ] Part 2 Two tests that fail now and then
- [ ] Part 3 Tables without columns on SQLite

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/more-small-fixes`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): only the cast at the end of a default is rewritten, on a column whose type is the renamed enum. Reason: that is what databases write; anything deeper in an expression is a person's text, and guessing in it could change its meaning.
- D3 (2026-12-23, adviser): part 3 starts after SQL Server (#913) is merged. Reason: that branch has the rule for the other databases and changes the same writer.

## Handoff

- Done: the plan. Nothing is built.
- Left: parts 1 to 3.
- Decisions: D1 to D3.
- Files: none yet.
- Open questions: none.
