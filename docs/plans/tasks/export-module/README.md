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
| 3 | `part-03-speed-failures-and-the-docs.md` | opus | #967 | Previews as fast as before, what happens without the module, the decision and the budgets written down; the pull request ready |

## Status

- [x] Plan drafted 2026-12-24.
- [ ] Part 1 The framework exports move
- [ ] Part 2 SQL and Markdown leave the core
- [ ] Part 3 Speed, failures and the docs

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/export-module`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): all exports but our own file and DBML go into `export.wasm`: SQL, Markdown for AI, Laravel, Blueprint and what comes after them. Reason: copying to the clipboard writes our file and DBML in the core; every other format is asked for in the export dialog alone.
- D3 (2026-12-24, adviser, the owner may change): the module's budget is its size on CI and 5% on top, as `dbml.wasm`'s (D3 of `archive/dbml-import/`). Reason: the budgets the owner approved cover the other modules and stay as they are.
- D4 (2026-12-24, adviser): it is fetched at idle after `import.wasm`, and like it left alone under Save-Data until an export asks for it. Reason: an export must work offline once the app has loaded (PG-10.2).
- D5 (2026-12-24, part 1): the import worker instantiates `export.wasm` at the first framework export, not when the module arrives as it does `import.wasm`. Reason: an instance takes memory every open diagram would pay for, and making one from the compiled module is quick.

## Handoff

- Done: part 1's code and tests; local checks pass. Waiting for CI on the pushed commit, then the budget is set from its sizes and the part ticked.
- Left: part 1's CI, then parts 2 and 3.
- Decisions: D1 to D5.
- Files: `crates/dbtablesketch-core/build.rs` (the schema without indentation and descriptions), the feature `export` in `crates/dbtablesketch-wasm/Cargo.toml` (`outside-module` leaves `WasmCore` out), `scripts/build-wasm.ts`, `apps/web/src/lib/core/import-*.ts`, `start-core-worker.ts`, `apps/web/tests/e2e/core-wasm-export-loading.spec.ts`.
- Open questions: none.
