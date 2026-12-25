# before-the-beta Repairs before the 0.3.0 beta (#1050)

Writing the user docs brought up faults that people who try the beta would meet first (#1050).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue before-the-beta part N from docs/plans/archive/before-the-beta/README.md.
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
| Worktree | `worktrees/before-the-beta` | 2026-12-25 |
| Branch | `feat/before-the-beta` from `origin/develop` at `fb5fbfce`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#1050] summary` | 2026-12-25 |
| Pull request | #1078 (draft; part 4 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #1050; part sub-issues #1074 to #1077 (label `part`) | 2026-12-25 |
| Criteria | none new: each fault gets a test under the criterion of its feature (IM-07, IM-13, SV-07, PG-11), and EX-11.2 and EX-11.4 get the tests they lack (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/before-the-beta`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1050] merge develop into feat/before-the-beta"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/before-the-beta/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Each repair starts with a test that fails for the reason the issue names. When it does not fail, write that in Handoff and leave the code alone.
- The page in `docs/wiki/` that describes a fault changes in the same part.
- `core.wasm`, `import.wasm` and the server's size are measured and written in Handoff.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-import.md` | opus | #1074 | Partitioned tables, INCLUDE columns and DBML groups |
| 2 | `part-02-postgresql-over-tls.md` | opus | #1075 | The server connects to a database that requires TLS |
| 3 | `part-03-typing-in-large-code.md` | opus | #1076 | The first typing in a text of 2,000 tables without a freeze (CM-03.6) |
| 4 | `part-04-files-and-shortcuts.md` | opus | #1077 | The notices about linked files, New window over plain HTTP, the list of shortcuts, EX-11.2, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-25.
- [x] Part 1 Import
- [x] Part 2 PostgreSQL over TLS
- [x] Part 3 Typing in large code
- [x] Part 4 Files and shortcuts

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/before-the-beta`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): partitions are not kept in the model: the table comes in and the log says that its partitions were left out. Reason: a diagram has no place for them, and losing the table is the fault.
- D3 (2026-12-25, part 1): the groups of a DBML text clash, its enums do not: they go on joining the ones with their names. Keep both therefore renames the groups before the paste (`with_renamed_groups`) and does not set `renames_clashes`, which would rename the enums too. Reason: the plan names groups only.
- D4 (2026-12-25, part 1): the log names the first ten partitions of a table and counts the rest. Reason: a table can have thousands.
- D5 (2026-12-25, part 2): the server trusts the system's root certificates (`tls-rustls-ring-native-roots`), not ones built into the binary. Reason: `webpki-roots` is CDLA-Permissive-2.0, which the license check does not take, while `rustls-native-certs` is in the binary already for the update check; the Docker image has `/etc/ssl/certs/ca-certificates.crt`.
- D6 (2026-12-25, part 2): the TLS tests use a second PostgreSQL that lets only encrypted connections in, started by a script, not the service container. Reason: a service container cannot be given a certificate made in the run, and the other tests go on proving that a database without TLS works.
- D7 (2026-12-26, part 3; corrected in part 4): in a diagram of more than 100 tables, counted in the whole diagram, a jump to a table more than two screens away moves the view at once. Nearer ones, and every jump in a smaller diagram, glide as before and as in the design preview, now at one zoom. Reason: a glide that far passes whole screens of tables in each frame, which cost tasks of over 50 ms, and nobody can follow it.
- D8 (2026-12-26, part 3): lines keep putting their tables out of view on the page up to 100 tables, and stop above. Reason: about 20 real-canvas tests click such tables in small diagrams (tried for every diagram in `031f0716` and taken back), and only in large ones do they cost anything a person feels. The same limit holds for drawing in steps: on `33e38406` a diagram of 16 tables filled in over a few frames when it opened, and SV-05.8 counted its tables meanwhile.
- D9 (2026-12-26, part 4): the Prisma command stays and its help says what it needs. Reason: with Prisma 7.10.1 it writes the SQL as soon as `prisma.config.ts` names a `datasource.url`, also one no server answers, and prints nothing with code 0 without it; no flag stands in for that file, and Prisma 6 refuses a schema written for 7.
- D10 (2026-12-26, part 4): the notice after opening from the list opens the file's version at once only when the browser holds nothing the file lacks (no unsaved changes, no waiting draft, no save in the browser after the file was last read or written); otherwise its button asks what Save asks. Reason: autosave leaves a changed file alone, so the newest changes can be in the browser only.
- D11 (2026-12-26, part 4): the sheet's Help area is now File and help, with six of the eight shortcuts; Focus on the selection and Fullscreen are under Canvas. Save as is left out where the server keeps the diagrams, since it has none.

## Handoff

- Done: parts 1 to 4.
- Left: nothing in the plan; the adviser checks part 4, merges and folds.
- Part 4, all in the app and its tests, no Rust:
  - The far jump of part 3 goes at once only in a diagram of more than 100 tables; a smaller one glides at any distance, as the preview does (`4d1e10cf`, D7; unit tests for both sizes).
  - New window works without `crypto.randomUUID` (PG-09.10; the test failed before).
  - The notices about a linked file: autosave tells once for each change of the file, with Decide...; opening from the list tells when the browser may read the file without asking, with Open the file's version (D10). `file-changed-notice.ts` is shared with the preview, which shows them with `?show=file-changed` and `?show=newer-file`. Unit tests under PG-17.4 and PG-09.7, end to end in `saving-file-changed-notice.spec.ts` on both pages.
  - The eight shortcuts are in the sheet on both pages (NV-11.1, reworded) and on the docs page (D11).
  - EX-11.2: `export-every-format.spec.ts` checks the name, the media type and the start of every format, and SQL from a diagram of each of the five dialects; the server's spec names the criterion too.
  - EX-11.4: `scripts/acceptance.ts` reads `crates/**/*.test.ts` as the suite `crates`; the `rust` job uploads two reports for it (`junit-crates`). Only EX-11.4 had no other test: every other criterion those files name was covered already, and none of their names is unknown.
  - Prisma: D9, the criterion IM-08.1 names it too.
- CI on `0ba7f28e` found two races in tests, both mended: CV-19.4's open table was compared before its name had taken the focus (since part 3 the rows come four a frame), and the preview's notice test edited while the pretend save still ran.
- For the fold: EX-11.2 and EX-11.4 can be ticked, which makes all of EX-11 ticked.
- Sizes after part 4: no Rust changed, so the modules and the server are as after part 3.
  - Part 1: partitioned MySQL and MariaDB tables come in, `INCLUDE` columns are named in the import log, DBML groups clash as a diagram file's do (tests under IM-07.1 and IM-11.2).
  - Part 2: the server connects to PostgreSQL over TLS. Without `sslmode` it encrypts when the database offers it; `require`, `verify-ca`, `verify-full` and `sslrootcert` work. A refused certificate, a missing certificate file and a database without TLS are named in the error at startup, without the password.
- Tests of part 2: seven in `crates/dbtablesketch-server/tests/postgres_tls.rs`, under SV-07.2 and SV-07.7. All seven failed before the change. Six need the database of `scripts/ci/tls-only-postgres.ts` (a new step in CI's `server tests (PostgreSQL 15)` job): without its variables they end early, except in that job, where they fail. To run them on the laptop, export the two lines the script prints and remove its container afterwards.
- Checked locally: the server's 346 tests on PostgreSQL 15 without TLS, with the TLS database beside it, and on SQLite; clippy for the server; `bun run check`; `bun test scripts/ci`; the crate licenses.
- Known limits, from sqlx: `require` does not check the certificate even with `sslrootcert` (the docs page says so), and `allow` never encrypts (not on the page).
- Sizes: the release binary on macOS ARM went from 9,220,944 to 9,419,632 bytes (gzip 4,570,323 to 4,654,236). No new crate. The server's image was 17,340,682 bytes gzip of 17,670,000 before TLS (CI on `57fcfa34`); 17,437,024 after it. The WebAssembly modules are untouched: `core.wasm` 450,114 of 452,000 bytes, `import.wasm` 757,209 of 820,000, `dbml.wasm` 399,537 of 406,600, `export.wasm` 256,945 of 269,700.
- Sizes after part 3 (CI on `b8f4b8ce`, gzip): `core.wasm` 450,099 bytes, `import.wasm` 757,280, `dbml.wasm` 399,536, `export.wasm` 256,972; no Rust changed. Every size budget passes unchanged.
- Part 3: the first typing in a text of 2,000 tables has no task over 50 ms. The freeze was not the editor: the cursor entering a table's block selects the table and moves the canvas there. CPU profiles and traces of CI's `performance` job named, one after another:
  1. Svelte Flow's glide zooms out and back in, and each zoom restyled about 15,000 elements (162 ms). It is straight at one zoom now, and in a diagram of more than 100 tables a table more than two screens away is gone to at once (D7).
  2. A whole screen of tables drawn in one task. New tables in view come a few a frame (`canvas/drawing-steps.ts`); CV-16's batches of 150 stay for more than 150 in view.
  3. The old drawing carried along into the new view. It is taken away first, over four frames (`leaveAndJump` in `canvas-view.svelte`).
  4. Tables out of view on the page as ends of lines. Above 100 tables from the core they stay off it (D8).
  5. The Tables list: its rows at a far place come eight a frame, and an opened table's columns four a frame.
  6. The whole diagram's render data sent after every edit for the open row's links. `CoreSession.joinedColumns` keeps it until a relationship changes.
- The test of part 3 (`code-typing-speed.spec.ts`) judges the first typing and the second, listens for 5 s after the last letter (1.2 s ended before the drawing did), prints both rounds with their long frames, and tries once more on a new page. New: `code-mode-far-jump.spec.ts` (CM-07.2, the zoom stays), and unit tests under CM-03.6.
- Longest task of the first typing: 262 ms before, 243 ms with steps, 177 to 220 ms with a straight glide, 163 to 171 ms with far jumps at once, 58 ms without the old drawing. On `e5949406`, the last commit with code, three attempts of `performance` in a row had none over 50 ms in the first round and none in the second, each on its first try.
- CI: all 62 checks passed on `e5949406`. Part 4 pushed before the run of that handover had ended, so nothing of it was left to mend.
- Not measured: a slower computer than CI's runner. The code of the editor itself did not change (colors, folds, completion), so it was not tested again by hand.
- Checked by the adviser on 2026-12-26: part 3 was checked from its diff, the 62 check runs on `e5949406` and the logs of its three `performance` attempts: no task over 50 ms in the first round or the second. One fault was found and mended in part 4: the far jump in small diagrams.
- Local machine: `cargo` beside `bun run check` runs out of memory, so run them one after the other.
- Decisions: D1 to D11.
- Files: `crates/dbtablesketch-server/Cargo.toml`, `src/infrastructure/db/postgres.rs` and `tests/postgres_tls.rs` in that crate; `scripts/ci/tls-only-postgres.ts` (new), `scripts/ci/server-tests-on-both-databases.ts`, `.github/workflows/ci.yml`, `docs/wiki/self-hosting/database.md`, `CHANGELOG.md`.
- Files of part 3: in `apps/web/src/lib/`, `features/canvas/` (`canvas-view.svelte`, `drawing-steps.ts` new, `flow-elements.ts`), `features/tables-panel/` (`tables-panel.svelte`, `column-list.svelte`, `table-list-item.svelte`), `features/shell/virtual-window.ts`, `features/code-mode/session-jump-canvas.ts`, `state/` (`after-frame.ts` new, `core-session.svelte.ts`, `viewport-state.svelte.ts`); `patches/@xyflow%2Fsvelte@2.0.3.patch` (run `bun install` after pulling); `docs/plans/11-ui-architecture.md`, `CHANGELOG.md`.
- Open questions: none.
