# more-small-fixes Small fixes after the imports and SQL Server (#926)

Faults found while building other tasks: a default that casts to an enum keeps the enum's old name when an import renames it, the server's binary tests now and then find their port in use, WS-02.3 failed once with the page not scrolled, SQLite's export writes a table without columns, and a default's cast outlives its enum's schema or database.

The work is four parts. Run each one in its own new session so the context stays small.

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
| Pull request | #930 (draft; part 4 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #926; part sub-issues #927 to #929 and #931 (label `part`) | 2026-12-23 |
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
| 3 | `part-03-tables-without-columns-on-sqlite.md` | opus | #929 | SQLite's export leaves such a table out with a line |
| 4 | `part-04-casts-without-their-enum.md` | opus | #931 | A default's cast follows a schema's change and goes when the enum does, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Defaults that name a renamed enum
- [ ] Part 2 Two tests that fail now and then (work pushed; CI waits for the conflict with `develop`, see Handoff)
- [ ] Part 3 Tables without columns on SQLite
- [ ] Part 4 Casts without their enum

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/more-small-fixes`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): only the cast at the end of a default is rewritten, on a column whose type is the renamed enum. Reason: that is what databases write; anything deeper in an expression is a person's text, and guessing in it could change its meaning.
- D3 (2026-12-23, adviser): part 3 starts after SQL Server (#913) is merged. Reason: that branch has the rule for the other databases and changes the same writer.
- D4 (2026-12-23, part 1): a cast without a schema takes the new schema when its enum had none and gets one, since the bare name was the whole name; when the enum had a schema, a bare cast stays bare (it was found on the search path). `public.` counts as the schema of an enum without one. A bare name is read in lower case and a quoted one as it is, as PostgreSQL does, so `'x'::Order_Status` does not name an enum called `Order_Status`. Reason: the exported SQL has to name a type that exists.
- D5 (2026-12-23, adviser): part 4 is added for the two faults part 1 found and left, and runs last. Reason: both write SQL that names a type that does not exist; the conversions it changes are also changed by SQL Server (#913, D3).

## Handoff

- Blocked: part 2 is written and passes locally, but CI did not run on `2d0cec1b` (only the four CodeQL checks, which passed). #930 conflicts with `develop` at `503cfe98` (SQL Server, #913, merged): the one conflicting file is `CHANGELOG.md`. Once `develop` is merged into the branch, part 2 needs CI on the new head commit, WS-02.3 in the website build included, and then its tick.
- Done: part 1, and part 2 up to CI. Part 2 changes tests only, so no CHANGELOG line.
  - The port: `RunningServer::start` in `binary.rs` takes a function that builds the command for a port. When the binary ends before its startup line with `cannot listen on` in its stderr, it starts again on another free port, at most five times; any other early end fails at once with the stderr in the message. `a_server_whose_port_is_taken_starts_on_another_one` holds a port and shows the second try. The binary tests passed ten times in a row locally.
  - WS-02.3, cause found: the test clicked during a smooth scroll. The import and export numbers both link to `#how-it-works`. The traces of #901's failed run (Website run 51247307473, attempt 1, both tries) show the third click failing each time: the heading was already in view while the second click's scroll was still running (scroll top 734, 727, 721, 715), Playwright jumped back to the link (4585) and clicked the same address, and the page stayed at 4585 until the timeout. It was not hydration or a layout shift. The test now waits for the `scrollend` that leaves the list in view before the next click. The page is not changed: a visitor would have to be back at the numbers and click within the second the scroll takes, and scrolling back by hand should stop that scroll (reasoned, not tried).
- Left: part 2's CI, then parts 3 and 4 (#913, which they waited for, is merged).
- Decisions: D1 to D5; none new.
- Files: `crates/dbtablesketch-server/tests/binary.rs`, `website/tests/e2e/landing-page.spec.ts`. Part 1's: `apps/web/src/lib/core/ts-core/operations/` (`enum-casts.ts`, its test, `paste-operations.ts`, `schema-operations.ts`), `crates/dbtablesketch-core/src/operations/` (`enum_casts.rs`, `enum_casts_tests.rs`, `paste_operations.rs`, `schema_operations.rs`), `packages/core-protocol/fixtures/import-our-files/cases.json`, `CHANGELOG.md`.
- For the next part: this worktree has the WebAssembly modules the core's Vitest needs; build them again after a Rust change with `cd apps/web && WASM_BINDGEN=~/prefetch/dbtablesketch/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin/wasm-bindgen bun run build:wasm`. Without them 18 tests fail, some after a minute each.
- Open questions: `crates/dbtablesketch-server/tests/healthcheck.rs` has its own `free_port()` and starts servers the same way, so it can still lose its port; this part named only `binary.rs`, so it is left for the adviser to place. Part 4 takes these two: renaming or deleting a schema (`schema.update`, `schema.delete`) leaves `core.` in the casts of its enums; and an import that turns a PostgreSQL enum into MySQL or SQLite values keeps the cast in the default (`'pending'::core.order_status`, seen in the shared cases), which those databases do not read.
