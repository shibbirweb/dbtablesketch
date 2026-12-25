# before-the-beta Repairs before the 0.3.0 beta (#1050)

Writing the user docs brought up faults that people who try the beta would meet first (#1050).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue before-the-beta part N from docs/plans/tasks/before-the-beta/README.md.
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
- [ ] Part 3 Typing in large code
- [ ] Part 4 Files and shortcuts

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/before-the-beta`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): partitions are not kept in the model: the table comes in and the log says that its partitions were left out. Reason: a diagram has no place for them, and losing the table is the fault.
- D3 (2026-12-25, part 1): the groups of a DBML text clash, its enums do not: they go on joining the ones with their names. Keep both therefore renames the groups before the paste (`with_renamed_groups`) and does not set `renames_clashes`, which would rename the enums too. Reason: the plan names groups only.
- D4 (2026-12-25, part 1): the log names the first ten partitions of a table and counts the rest. Reason: a table can have thousands.
- D5 (2026-12-25, part 2): the server trusts the system's root certificates (`tls-rustls-ring-native-roots`), not ones built into the binary. Reason: `webpki-roots` is CDLA-Permissive-2.0, which the license check does not take, while `rustls-native-certs` is in the binary already for the update check; the Docker image has `/etc/ssl/certs/ca-certificates.crt`.
- D6 (2026-12-25, part 2): the TLS tests use a second PostgreSQL that lets only encrypted connections in, started by a script, not the service container. Reason: a service container cannot be given a certificate made in the run, and the other tests go on proving that a database without TLS works.
- D7 (2026-12-26, part 3): a jump to a table more than two screens away moves the view at once; nearer ones glide as before, now at one zoom. Reason: a glide that far passes whole screens of tables in each frame, which cost tasks of over 50 ms, and nobody can follow it.

## Handoff

- Done: parts 1 and 2.
  - Part 1: partitioned MySQL and MariaDB tables come in, `INCLUDE` columns are named in the import log, DBML groups clash as a diagram file's do (tests under IM-07.1 and IM-11.2).
  - Part 2: the server connects to PostgreSQL over TLS. Without `sslmode` it encrypts when the database offers it; `require`, `verify-ca`, `verify-full` and `sslrootcert` work. A refused certificate, a missing certificate file and a database without TLS are named in the error at startup, without the password.
- Tests of part 2: seven in `crates/dbtablesketch-server/tests/postgres_tls.rs`, under SV-07.2 and SV-07.7. All seven failed before the change. Six need the database of `scripts/ci/tls-only-postgres.ts` (a new step in CI's `server tests (PostgreSQL 15)` job): without its variables they end early, except in that job, where they fail. To run them on the laptop, export the two lines the script prints and remove its container afterwards.
- Checked locally: the server's 346 tests on PostgreSQL 15 without TLS, with the TLS database beside it, and on SQLite; clippy for the server; `bun run check`; `bun test scripts/ci`; the crate licenses.
- Known limits, from sqlx: `require` does not check the certificate even with `sslrootcert` (the docs page says so), and `allow` never encrypts (not on the page).
- Sizes: the release binary on macOS ARM went from 9,220,944 to 9,419,632 bytes (gzip 4,570,323 to 4,654,236). No new crate. The server's image was 17,340,682 bytes gzip of 17,670,000 before TLS (CI on `57fcfa34`); the size after it is in the `docker image` job of this part's commit, not read yet. The WebAssembly modules are untouched: `core.wasm` 450,114 of 452,000 bytes, `import.wasm` 757,209 of 820,000, `dbml.wasm` 399,537 of 406,600, `export.wasm` 256,945 of 269,700.
- CI: on `57fcfa34`, where this part began, nothing had failed; `server e2e` was still running when last read. CI on this part's commit is open. Part 3 reads its check runs first, `server tests (PostgreSQL 15)`, `docker image` and the release builds (Windows and ARM) above all, and fixes what failed there in a commit of its own.
- Checked by the adviser on 2026-12-26: part 2 was checked from its diff and its check runs: all 62 passed on `8edaf145`, and the seven TLS tests ran there against the TLS-only database.
- Part 3 in progress. Cause, from a CPU profile and a trace of `performance` (`0c5fdd06`, `09c049a8`): not the editor. The cursor entering a table's block makes the canvas glide there, and Svelte Flow's glide zooms far out and back in on the way. `--canvas-zoom` on the canvas then changes in every frame, and one restyle of its 14,935 elements took 162 ms, the next 131 ms. First round: 186, 234, 262 and 221 ms as it was; 151, 195, 243 and 169 ms with new tables drawn in steps (`canvas/drawing-steps.ts`); 132, 165 and 177 ms with a straight glide at one zoom (`32a9d98d`; the largest restyle is 40 ms). What was left there: a line across the view puts the tables at both its ends on the page, so the ones out of view, added first and at once, were drawn in one task of 194 ms; they come in steps too now, after the ones in view. That changed nothing (105, 176, 211, 166 and 76 ms on `b59250c6`): the core's answer had more than 150 tables with its margins, so CV-16's batch of 150 was taken and not the steps. With the tables in view deciding, and far jumps at once (D7), 103, 51, 163 and 97 ms on `069dac20`. Left there: far ends of the old view's lines that became full tables in the first task, its long lines crossing the new view, and the Tables list laying the page out inside the jump. Now a jump to a part with nothing drawn takes the old drawing away first, and the list reads its scroll position in the next frame: 58 ms and, on the second page, none (`49f57362`), with one of 51 ms in a second round. Left there: the opened row of the Tables list (44 ms, now four columns a frame), the selection and the pan in one task (now a frame apart), and the whole diagram's render data sent after every edit for the open row's links (32 ms, now kept until a relationship changes). On `e24e5a9e`, on a slower runner: 62, 50 and 53 ms, then 63, 56 and 54 ms, with 51 and 50 ms in the second rounds. Left there: taking the old drawing away (70 ms), the list drawing all rows of its new place (45 ms) and garbage collection of about 20 ms inside a full step. They are spread over frames now (`state/after-frame.ts`). On `c868524c`: one of 69 ms, then one of 61, none in the second rounds; but the canvas was still drawing when the test stopped listening, 1.2 s after the last letter (one of 77 ms was missed), so it listens for 5 s now. The one left took the lines away with the tables at their ends, out of view: above 100 tables from the core a line no longer brings those onto the page (`mostTablesWithFarEnds`; below that about 20 tests click them, see 6f2df349). Not measured yet. `code-typing-speed.spec.ts` judges the first typing now; its second test, the trace, goes out before the part ends.
- Left: parts 3 and 4.
- For part 3: start from this README and the part's Code section. Nothing of part 2 touches the app.
- Local machine: `cargo` beside `bun run check` runs out of memory, so run them one after the other.
- Decisions: D1 to D7.
- Files: `crates/dbtablesketch-server/Cargo.toml`, `src/infrastructure/db/postgres.rs` and `tests/postgres_tls.rs` in that crate; `scripts/ci/tls-only-postgres.ts` (new), `scripts/ci/server-tests-on-both-databases.ts`, `.github/workflows/ci.yml`, `docs/wiki/self-hosting/database.md`, `CHANGELOG.md`.
- Open questions: none.
