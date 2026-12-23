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
- [ ] Part 2 SQL and Markdown leave the core
- [ ] Part 3 Speed, failures and the docs

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/export-module`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): all exports but our own file and DBML go into `export.wasm`: SQL, Markdown for AI, Laravel, Blueprint and what comes after them. Reason: copying to the clipboard writes our file and DBML in the core; every other format is asked for in the export dialog alone.
- D3 (2026-12-24, adviser, the owner may change): the module's budget is its size on CI and 5% on top, as `dbml.wasm`'s (D3 of `archive/dbml-import/`). Reason: the budgets the owner approved cover the other modules and stay as they are.
- D4 (2026-12-24, adviser): it is fetched at idle after `import.wasm`, and like it left alone under Save-Data until an export asks for it. Reason: an export must work offline once the app has loaded (PG-10.2).
- D5 (2026-12-24, part 1): the import worker instantiates `export.wasm` at the first framework export, not when the module arrives as it does `import.wasm`. Reason: an instance takes memory every open diagram would pay for, and making one from the compiled module is quick.

## Handoff

- Done: part 1. `export.wasm` writes the Laravel and Blueprint exports, `import.wasm` exports only its parser, and every golden file comes out of the built module byte for byte (`crates/dbtablesketch-wasm/tests/`). It is fetched at idle after `import.wasm`, under Save-Data only by an export; a failed load is tried again by the next export; a parse and an export wait only for their own module.
- Sizes on CI (gzip bytes; before part 1 in brackets): `core.wasm` 395,766 (397,135) of 400,000; `import.wasm` 729,861 (818,341) of 820,000; both 1,125,627 (1,215,476) of 1,220,000; `dbml.wasm` 175,204 (175,231) of 177,955; `export.wasm` 206,386 of 216,706, its size and 5% (D3). All four are 1,507,217, under 2,000,000. First load, measured locally: 206,609 of 210,000. The Docker image passes its check; read its size in the `docker image` job's log.
- Checked by the adviser on 2026-12-24: every check on `2ad7c8d6` (part 1) passed, CV-25.4 on its one re-run (44.4% of frames dropped the first time, 42% allowed).
- For parts 2 and 3: the export dialog has no text preview, as their files said at first; Download asks for one file.
- Left: parts 2 and 3.
- For part 2: the schema text and the build paths are already shortened in every module, so the room left in `core.wasm` comes from the exporters that move. `export.wasm` is over its budget once they are in it: set `exportGzipBytes` again by D3 from CI's modules (`gh run download <run> -n wasm-modules`). `scripts/build-wasm.ts` runs `cargo fetch` first, to name cargo's folders in `--remap-path-prefix`.
- For part 3: a module that cannot load still answers with "The export module could not load: <the browser's words>"; D11 in `04-decisions.md` and CR-04.1 still say `import.wasm` writes the framework exports or that there are two builds.
- Decisions: D1 to D5.
- Files: `crates/dbtablesketch-core/build.rs`, the feature `export` in `crates/dbtablesketch-wasm/Cargo.toml` (`outside-module` leaves `WasmCore` out), `scripts/build-wasm.ts`, `scripts/bundle-size.ts`, `apps/web/src/lib/core/import-*.ts`, `start-core-worker.ts`, `app-prefetch.ts`, `apps/web/tests/e2e/core-wasm-export-loading.spec.ts` (its idle and Save-Data steps are shared in `core-wasm-pages.ts`).
- Open questions: none.
