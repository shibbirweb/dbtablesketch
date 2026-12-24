# export-module Exports in a module of their own (#964)

`core.wasm` and `import.wasm` are at the end of their budgets: 787 of 400,000 bytes and about 1,700 of 820,000 are left, and code mode, schemas, checks and more exports need room. The exports move into `export.wasm`, a module of its own as `dbml.wasm` is, so the features to come fit and no budget the owner approved is raised.

Nothing changes for users: every export gives the same file, byte for byte, offline too.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue export-module part N from docs/plans/tasks/export-module/README.md.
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
| Worktree | `worktrees/export-module` | 2026-12-24 |
| Branch | `feat/export-module` from `origin/develop` at `7983bc1a`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#964] summary` | 2026-12-24 |
| Pull request | #968 (draft; part 3 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #964; part sub-issues #965 to #967 (label `part`) | 2026-12-24 |
| Criteria | none new; CR-04, EX-01 to EX-04, EX-10 and PG-10.2 keep holding | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/export-module`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, an apt 403 while installing Playwright. A queued or cancelled `rust (macos-latest)` that no runner took does not keep a part from ending: say so.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works in another worktree, on comparing versions (`features/version-history/`, `diagram-editor.svelte`, `features/shell/`): change none of its files. The laptop has 8 GB of memory: one `cargo` command at a time.
- No export changes by a byte: the shared fixtures in `packages/core-protocol/fixtures/export/` and `export-files/` stay as they are, and every module and the native core give them.
- Budgets (gzip): `core.wasm` 400,000, `import.wasm` 820,000, both 1,220,000, first load 210,000, the Docker image 17,670,000: never raised, and not lowered here either. `export.wasm` gets its own by D3. All WebAssembly together stays under the 2,000,000 of D11. Write every size in Handoff after every part.
- The laptop runs `cargo` for one build at a time and is cleaned after it; `wasm-bindgen` is the pinned one (`WASM_BINDGEN`).
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/export-module/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-framework-exports-move.md` | opus | #965 | `export.wasm`, built, measured and fetched as `import.wasm` is, with the Laravel and Blueprint exports out of `import.wasm`; the small savings in every module |
| 2 | `part-02-sql-and-markdown-leave-the-core.md` | opus | #966 | The SQL and Markdown exports written in `export.wasm`, the same bytes as before, with the room they leave in `core.wasm` |
| 3 | `part-03-speed-failures-and-the-docs.md` | opus | #967 | Exports as fast as before, what happens without the module, the decision and the budgets written down; the pull request ready |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 The framework exports move
- [x] Part 2 SQL and Markdown leave the core
- [ ] Part 3 Speed, failures and the docs

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/export-module`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): all exports but our own file and DBML go into `export.wasm`: SQL, Markdown for AI, Laravel, Blueprint and what comes after them. Reason: copying to the clipboard writes our file and DBML in the core; every other format is asked for in the export dialog alone.
- D3 (2026-12-24, adviser, the owner may change): the module's budget is its size on CI and 5% on top, as `dbml.wasm`'s (D3 of `archive/dbml-import/`). Reason: the budgets the owner approved cover the other modules and stay as they are.
- D4 (2026-12-24, adviser): it is fetched at idle after `import.wasm`, and like it left alone under Save-Data until an export asks for it. Reason: an export must work offline once the app has loaded (PG-10.2).
- D5 (2026-12-24, part 1): the import worker instantiates `export.wasm` at the first framework export, not when the module arrives as it does `import.wasm`. Reason: an instance takes memory every open diagram would pay for, and making one from the compiled module is quick.

## Handoff

- Done: parts 1 and 2. `export.wasm` writes SQL, Markdown for AI, Laravel and Blueprint; `core.wasm` writes only our own file and DBML. Every file of `fixtures/export/` and the Laravel and Blueprint golden files come out of the built modules byte for byte (`crates/dbtablesketch-wasm/tests/`); no fixture changed.
- Sizes on CI, commit `a0aa99c1` (gzip bytes; after part 1 in brackets): `core.wasm` 363,557 (395,766) of 400,000, so 36,443 are free; `import.wasm` 729,966 (729,861) of 820,000; both 1,093,523 (1,125,627) of 1,220,000; `dbml.wasm` 175,149 (175,204) of 177,955; `export.wasm` 222,647 (206,386) of 233,780, its size and 5% (D3). All four are 1,491,319, under 2,000,000. First load 206,621 of 210,000. Docker image 16,132,627 of 17,670,000.
- What was freed: 32,209 bytes of `core.wasm`, measured for the whole move and not step by step: the exporters, the quoting of PostgreSQL names and the zip writer left together. Of `export/`, the core keeps only the request, the scope, the file name, our own file, DBML and the outside job.
- CI: all 60 check runs on `a0aa99c1` passed. The commit after it changes only the budget and this README.
- Changed from the Code section: one list, `EXPORT_FORMATS`, holds all six names in `hello`'s order, in place of `export_formats()` and a constant for the moved formats alone. The zip writer and `ExportContent::Files` are behind `file-exports` too.
- Refusals: the TypeScript core and the WebAssembly core are compared over every refusal (`core-equal-results.test.ts`); the module test writes out the errors the native tests expect. No test runs the native Rust core and the modules side by side.
- Seen once: one test of `apps/web/src/lib/core` failed in a local run beside other suites; its name was not kept. Four later runs passed, three of them under the same load. A cancel test that could race the export was then replaced by a fixed one in `wasm-core.test.ts`; whether it was that test is not known.
- Checked by the adviser on 2026-12-24: every check on `99ac5008` (part 2) passed. `develop` is merged in after it: since #969 a pull request and a beta build no macOS binary, and the gate has no macOS exception.
- Measured on CI at `dac58d56`, 2,000 tables, before and after: SQL first 69 and 74 ms, 212 to 234 ms after; later exports about 75 ms, 150 ms after. Making the instance takes 0.1 ms, reading the diagram through a JSON value took the rest, so `export.wasm` reads it straight into the model.
- Left: part 3, under way: the app, the tests and the documents are written; the speed is being measured on CI. The steps named "before export.wasm" in the `performance` job of `ci.yml` are temporary and go once the times are here, and the `export` budgets are set from them.
- For part 3: SQL and Markdown now cross to another worker with the whole diagram as JSON, so their speed on a large diagram is the thing to measure; under Save-Data the first of them fetches the module, so it needs the network. A module that cannot load answers "The export module could not load: <the browser's words>". Still to correct: D11 in `04-decisions.md` (the other exports "stay in `core.wasm`", `import.wasm` writes the framework exports), CR-04.1 (two builds) and EX-11.4, which names the registry `EXPORTERS` (now `CORE_EXPORTERS` and `FILE_EXPORTERS`). `09-core-interface.md` and `10-architecture.md` are up to date.
- Decisions: D1 to D5.
- Files: `crates/dbtablesketch-core/src/export/` (`mod.rs`, `export_requests.rs`), `crates/dbtablesketch-core/src/postgresql_names.rs`, the feature `file-exports` in `crates/dbtablesketch-core/Cargo.toml`, `crates/dbtablesketch-wasm/src/export_writer.rs`, `performance-budgets.json`, `apps/web/tests/e2e/core-wasm-export-loading.spec.ts`.
- Open questions: none.
