# mariadb-dialect MariaDB listed, detected and with its own types and SQL (#51, #237)

DB-02 and DB-11: a diagram can be a MariaDB diagram from the start (new diagram, `?driver=mariadb`, the status bar's menu, a detected `mariadb-dump`), with MariaDB's own type catalog (`uuid`, `inet4`, `inet6` and the rest), its own SQL writer proven on a real MariaDB in CI, and conversion to and from MySQL and PostgreSQL. It covers DB-02.1 to DB-02.4 and DB-11.1 to DB-11.4 in `docs/plans/acceptance/01-canvas-editor.md`. CHECK constraints (CO-20), SQLite (DB-10) and SQL Server (DB-15) are tasks of their own.

Until now both cores read MariaDB with MySQL's lists and writer (`archive/phase-2-criteria/` D7). The file format already has the `mariadb` dialect, so nothing changes there. This is the first Phase 2 task (milestone 0.3.0).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue mariadb-dialect part N from docs/plans/tasks/mariadb-dialect/README.md.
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
| Worktree | `worktrees/mariadb-dialect` | 2026-12-22 |
| Branch | `feat/mariadb-dialect` from `origin/develop` at `06555d4d`; each part pulls it first | 2026-12-22 |
| Commits | `<type>:[#237] summary` | 2026-12-22 |
| Pull request | #864 (draft; part 4 marks it ready) | 2026-12-22 |
| CI | every part | 2026-12-22 |
| Issues | #51 (DB-02), #237 (DB-11); part sub-issues #860 to #863 under #237 (label `part`) | 2026-12-22 |
| Criteria | DB-02.1 to DB-02.4, DB-11.1 to DB-11.4 (tests name them; the adviser ticks them at the fold) | 2026-12-22 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/mariadb-dialect`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): RL-09.2, SE-04.1, SE-10.1, PG-11.2, an apt 403 while installing Playwright, and `rust (macos-latest)` waiting for a runner. A failure on every run of this branch is this branch's, never a flake: fix it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Both cores change together: the Rust core (`crates/dbtablesketch-core`) is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures in `packages/core-protocol/fixtures/`. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command, then make the Rust test pass against it.
- MySQL and PostgreSQL behavior stays exactly as it is: no existing fixture of theirs changes.
- A new dialect is a new entry or type in a registry, never a growing `match` (AGENTS.md, Architecture).
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body (`scripts/acceptance.ts` reads it only there).
- Rust changed: `cargo fmt`, `cargo clippy --all-targets`, `cargo test`, then `cargo clean`. App: the changed files' Vitest and `bun run check`. Never run Playwright locally.
- The design preview is not changed by this plan (D3).
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/mariadb-dialect/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-types-and-conversion.md` | opus | #860 | MariaDB's own type catalog and dialect conversions in both cores (DB-11.1, DB-11.4, DB-02.4 in the core) |
| 2 | `part-02-detection-and-import.md` | opus | #861 | `mariadb-dump` output detected as MariaDB and imported with its types and defaults (DB-02.3, DB-11.3) |
| 3 | `part-03-sql-writer-on-mariadb.md` | opus | #862 | MariaDB's own SQL writer in both cores and its run on MariaDB in the CI `sql` job (DB-11.2) |
| 4 | `part-04-mariadb-in-the-app.md` | opus | #863 | MariaDB in the new diagram choices, the driver link, the dialect menu and the import dialog (DB-02.1, DB-02.2, DB-02.4 on screen), CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-22.
- [x] Part 1 MariaDB's types and conversions (2026-12-22)
- [x] Part 2 Detection and import (2026-12-22)
- [x] Part 3 The SQL writer, run on MariaDB (2026-12-22)
- [ ] Part 4 MariaDB in the app

## Decisions

- D1 (2026-12-22, adviser): Phase 2 building starts with MariaDB, DB-02 and DB-11 as one task. Reason: the owner ended the pause ("continue with Phase 2"); it is first in the plan's order (`03-feature-scope.md`, Databases) and needs no new screen, so it does not wait for the owner's look at the design preview.
- D2 (2026-12-22, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/mariadb-dialect`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D3 (2026-12-22, adviser, the owner may change): the status bar's shared dialect menu takes the dialects it offers from its caller; the real editor offers PostgreSQL, MySQL and MariaDB, the design preview keeps its two. The parity test compares the menu's button and the entries both have. Reason: DB-02.1 needs the entry, and the preview is not changed without the owner's approval; its sample converter knows only two dialects.
- D4 (2026-12-22, adviser): the CI `sql` job runs MariaDB 12.3, not the 11.8 DB-11.2 names with "(verify)". Reason: 12.3 is the current long-term release (2026-05-28, supported to 2029-06; endoflife.date, checked 2026-12-22; the `mariadb:12.3` image exists). The adviser rewords DB-11.2 at the fold.
- D5 (2026-12-22, adviser): PostgreSQL to MariaDB keeps `uuid` as `uuid` (exact) and turns `inet` into `inet6` (listed, a network mask is lost); the rest is PostgreSQL to MySQL's list. Reason: DB-11.4 names only the other directions, and MariaDB has the nearer types.
- D6 (2026-12-22, adviser): between MariaDB and PostgreSQL, `uuid()` and `gen_random_uuid()` are rewritten into each other, and `current_timestamp()`, the form `mariadb-dump` writes, becomes `now()`. Reason: PostgreSQL has no `uuid()` and refuses `current_timestamp()` with parentheses. MySQL's conversions stay as they are.
- D7 (2026-12-22, adviser): all four parts on Opus. Reason: two cores must agree byte for byte, and each part has choices the documentation decides.
- D8 (2026-12-22, part 1): MySQL to MariaDB has one type entry after all, `geomcollection` to `geometrycollection` (exact, not reported). Reason: MariaDB does not document MySQL's other name, so it is not in its catalog; without the entry such a column would be reported (DB-02.4) and exported with a name MariaDB does not document.
- D9 (2026-12-22, part 1): a conversion says whether both dialects write integer display widths (`keepsDisplayWidths`, `keeps_display_widths`), true only between MySQL and MariaDB. Reason: every switch dropped them, so `tinyint(1)` came back from MariaDB as `tinyint`, against DB-02.4. The PostgreSQL pairs drop them as before.
- D10 (2026-12-22, part 1): `sql_tsi_year` is an alias of `year`, and `vector` needs its length. Reason: MariaDB's pages document both (`VECTOR(N)`); the part file did not name the first.
- D11 (2026-12-22, adviser, the owner may change): the import keeps MariaDB's `longtext` column with a `json_valid` check as the dump writes it, not as `json`. Reason: MariaDB stores JSON that way, the check stays with the column, and no criterion asks for more.
- D12 (2026-12-22, adviser): MariaDB's writer leaves out an index on an expression and says so in a comment line. Reason: MariaDB 12.3.4 refuses such an index, and one refused line stops the whole script; the many-to-many line sets the pattern.
- D13 (2026-12-22, adviser): in MariaDB SQL a column's only unnamed check comes after its comment; named checks and several checks become table lines. Reason: MariaDB 12.3.4 refuses the other forms. The rules checked stay the same.
- D14 (2026-12-22, adviser, the owner may change): SQL export writes only the diagram's own database: a MySQL diagram no longer offers a MariaDB file, or a MariaDB diagram a MySQL one, until its dialect is switched. Reason: since part 3 the two are written differently, the export does not convert types, and MySQL refuses `uuid`; PostgreSQL already works this way, and the dialog says to switch.

## Handoff

- Done: parts 1 to 3. Part 3: MariaDB has its own SQL writer, `mariadbDialect` (`ts-core/export/sql/mariadb-dialect.ts`) and `MariaDbDialect` (`export/sql/mariadb_dialect.rs`), built on MySQL's. `uuid()`, `uuid_v4()` and `uuid_v7()` defaults have no parentheses; a column's only unnamed check comes after its comment, other column checks are table lines; an index on an expression is a comment line (D12, D13). Tests: DB-11.2 in `mariadb-sql.test.ts`, `sql-on-databases.test.ts` and `export/sql/tests.rs`, on the part 2 dump and on `mariadb-hard-cases.ts`. Only the MariaDB export fixture changed.
- Local checks for part 3: the TypeScript core's Vitest, `bun run check`, `cargo clippy --all-targets` and `cargo test` pass; the four database tests passed on a local `mariadb:12.3` container, removed afterwards. `cargo clean` was not run (the session's safety check refused it), so this worktree's `target/` is still there.
- CI for part 3: all 56 checks passed on `96dc66ba` (the same code as `6109afe2`), `rust (macos-latest)` and `acceptance` included; `e2e (app 3/3)` (RL-09.2, a listed flake) and `rust (macos-latest)` (no runner before) on their second attempt. The `sql (MariaDB 12.3)` log shows MariaDB 12.3.4 and the four DB-11.2 tests run, none skipped. The commit after it changes only this README.
- Left: part 4.
- For the adviser: `sql (MariaDB 12.3)` is a new check, made required with `scripts/ci/sync-required-checks.ts` once it has passed; DB-11.2 is reworded at the fold (D4).
- For part 4: the CHANGELOG has no line about MariaDB yet; it should cover the detection, the import and the SQL export too. Importing a MariaDB dump into a MySQL diagram now also warns "The input is MariaDB and the diagram is MySQL; column types are kept as written", the warning every pair of different dialects gets.
- Names the catalog leaves out, so an import keeps them as unknown types: `serial`, `long`, `row`, `number`, `varchar2`, `clob`, `raw` and `geomcollection`. `uuid_v4` and `uuid_v7` are default functions beside `uuid`. `vector` needs its length.
- A flake not on the rules' list: DM-10.2 (`apps/web/tests/server/dashboard-sort-view-star.spec.ts:126`) failed in `server e2e` on `0f23c2f0`, both tries: the test's reload aborts the star's `PUT .../favorite`. It is not this branch's: the test should wait for that response before it reloads. Left for the adviser, outside this plan's parts.
- CI: re-run only the newest commit's CI: a re-run on an older one cancels the newer (`ci.yml`, one run per branch).
- Decisions: D1 to D13 (none new in part 3).
- Files: this folder. In a fresh worktree the app's tests and `bun run check` need `bunx --bun svelte-kit sync` and `bun run build:wasm` in `apps/web` first (`WASM_BINDGEN` names the pinned CLI, a copy is in `~/prefetch/dbtablesketch/wasm-bindgen/`); without the modules the tests that start the core time out. This worktree's modules are from before part 2.
- Open questions: none.
