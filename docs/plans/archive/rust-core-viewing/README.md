# rust-core-viewing The Rust core validates, renders and searches (#252, CR-03)

The third CR-03 task (#252, the Rust core crate). After `archive/rust-core-model/` (#663) and `archive/rust-core-editing/` (#670), the Rust core reads and writes files and runs every operation with undo and redo; 84 of the conformance suite's 116 checks pass natively and 32 are skipped. This task adds what the canvas and panels read: validation with the `issues` event (`validate`), the render data and the viewing requests (`index.get`, `object.get`, `enums.get`, `render.get`, `view.set`, `viewport.set` with `changed.upserted`) and `search`, so the 17 viewing, search and validation checks pass too. It covers CR-03.4 (validation equal to the TypeScript core on shared issue fixtures) and CR-03.9 (search equal on the queries of its tests) in `docs/plans/acceptance/07-platform.md`.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-viewing part N from docs/plans/tasks/rust-core-viewing/README.md.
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
| Worktree | `worktrees/rust-core-viewing` (the only feature worktree) | 2026-12-12 |
| Branch | `feat/rust-core-viewing` from `origin/develop` at `3ce76e9`; each part pulls it first | 2026-12-12 |
| Commits | `<type>:[#252] summary` (`feat:` for crate code, `test:` for shared fixtures and their tests, `docs:` for the plan) | 2026-12-12 |
| Pull request | #675 (draft; part 3 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #252 (CR-03, the feature); part sub-issues #672, #673, #674 (label `part`) | 2026-12-12 |
| Criteria | CR-03.4 and CR-03.9 in `docs/plans/acceptance/07-platform.md` (tests name them; the adviser ticks them at the fold) | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-viewing`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; PF-01.5, PF-03.1 and RL-09.2 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11 is checked in CI). New rules and requests are registry entries (validation rules as one type per rule, as `validation/validation-rule.ts` has them; requests in the core's request registry).
- The TypeScript core is the reference: port each rule and request from its file with the same codes, messages and ordering. The only TypeScript changes allowed are the shared fixture tests this plan names (a TypeScript test that reads the same fixture file the Rust test reads); never change the TypeScript core's behavior.
- `crates/dbtablesketch-core-harness/passing-checks.txt` only grows; a part that makes a listed check fail has broken something.
- Rust: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked` locally, build the harness and run its Bun test (its README says how), then `cargo clean` after the last cargo command. Never run Playwright locally. No CHANGELOG line: nothing a user sees changes yet.
- Never read a file through a path with a glob or `..` outside the worktree; find the exact path first. Never add a deliberately bad dependency to a real `Cargo.toml`.
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/rust-core-viewing/`.

## Shared result files

- `crates/dbtablesketch-core-harness/passing-checks.txt`: grows part by part.
- Shared fixtures both cores' tests read (part 1 for issues, part 3 for search queries), in a folder both can reach, for example `packages/core-protocol/fixtures/` (decide in part 1 and record it).

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-validation-and-issues.md` | opus | #672 | Every validation rule, `validate`, the `issues` event after `new`, `open` and each change; shared issue fixtures run by a Rust test and a TypeScript test naming CR-03.4 |
| 2 | `part-02-render-data-and-viewing.md` | opus | #673 | Render data and geometry; `index.get`, `object.get`, `enums.get`, `render.get`, `view.set` |
| 3 | `part-03-viewport-and-search.md` | opus | #674 | `viewport.set` with `changed.upserted`; `search` with shared queries run by both cores' tests naming CR-03.9; the pull request ready |

## Status

- [x] Plan drafted 2026-12-12.
- [x] Part 1 Validation and issues (CR-03.4), 2026-12-12: 15 rules, `validate`, `issues`; 88 checks pass natively
- [x] Part 2 Render data and viewing requests, 2026-12-12: `rendering/` and `viewing/`, five requests; 93 checks pass natively
- [x] Part 3 Viewport and search (CR-03.9), 2026-12-12: `viewport.set`, `changed.upserted`, `search`, shared search fixtures; 101 checks pass natively

## Decisions

- D1 (2026-12-12, adviser): validation, viewing and search in one task, as the next step of D1 in `archive/rust-core-model/` (CR-03 in tasks). Reason: the viewing requests and `changed.upserted` read the same render data, and validation's `issues` event rides on every change the editing task built; 17 of the 32 skipped checks.
- D2 (2026-12-12, adviser): CR-03.4 and CR-03.9 are proved with shared fixture files that a Rust test and a TypeScript test both read and assert on, rather than with expected values typed into the Rust test. Reason: the criteria say "a shared set ... that both cores' tests run" and "the queries of its search tests"; one file keeps both cores honest when either changes.
- D3 (2026-12-12, adviser): every part on Opus. Reason: equal results to the TypeScript core across rules, render sizes and search ranking are subtle.
- D4 (2026-12-12, part 1): shared fixtures live in `packages/core-protocol/fixtures/<area>/` (part 1: `issues/`), one `<case>.dbts.json` document per case with its expected result in a file next to it (`<case>.issues.json`, the `{ errors, warnings }` the TypeScript core gives), described in the folder's README. Both tests list the folder, so a new case needs no test change. Reason: a document file is what `open` reads, so each test also opens it through its core and checks the pushed `issues` and `validate`; part 3 can put its search queries in `fixtures/search/` the same way.

- D5 (2026-12-12, part 2): `render.get` sends no `progress` event, as the TypeScript core's `render.get` in `viewing-requests.ts` sends none. Reason: the part's Known fact said it reports progress for large scopes, but the reference core has no threshold or event to copy, and equal behavior is the rule; `09-core-interface.md` still describes progress as intended.
- D6 (2026-12-12, part 3): `search` orders matches with the same score by name, then id, with `search::locale_compare`, a small stand-in for JavaScript's `localeCompare` (the root locale's collation): base characters first (ASCII punctuation and symbols in the collation's order, then digits, then letters ignoring case, Latin-1 accents folded to their base letter), then accents (none first), then case (lower case first), then UTF-16 code units. Checked against Bun's `localeCompare` on mixed case, punctuation, digits and accents. Reason: equal order is CR-03.9, and a full collation crate (ICU data) would grow `core.wasm` for names that are almost always identifiers; letters outside Latin-1 order by code point, where the collation may differ (only ties on equal scores are affected). Lengths and positions count UTF-16 code units, as TypeScript does (the spike counted characters); the `names` search fixture proves it on `📦 packages`.

## Handoff

- Done: part 3, so every part. `crates/dbtablesketch-core/src/viewing/viewport.rs` (`require_rect`, `viewport.set` with the rect, detail and zoom checks of `viewing-requests.ts`), `src/session/mod.rs` (`Viewport` on `CoreState`, ended by `replace_document`, so by `new`, `open` and `close`; `visible_render_data` fills `changed.upserted` as `core-state.ts` does), `src/search/` (`search_document`, `match_score` on UTF-16 code units, the `fuzzy`, `contains` and `qualified` rules; `name_order.rs` with `locale_compare`, D6), `src/viewing/search_request.rs` (`search` with the TypeScript checks and message). Both are in the request registry, so they are capabilities. `viewing/tests.rs`: 5 more tests (14). Shared search fixtures in `packages/core-protocol/fixtures/search/` (`blog`, `names`; 45 queries, README), read by `crates/dbtablesketch-core/tests/search_fixtures.rs` and `apps/web/src/lib/core/ts-core/search-fixtures.test.ts`, 3 tests each naming CR-03.9. `passing-checks.txt`: 93 to 101 (the 6 viewport checks and the 2 search checks). Local: cargo fmt, clippy, cargo test, the harness test, the search and validation vitest, `bun run check` pass; `cargo clean` ran.
- Left: the adviser's checks, the merge and the fold (tick CR-03.4 and CR-03.9). Still skipped, 15 checks, each waiting for a later CR-03 task: SQL and JSON import (`import.parse`, `import.apply`, `import.discard`, `open:sql`, too large, progress and cancel: 8 checks, CR-03.5, CR-03.6, CR-03.12), exports and `clipboard.copy` (`export` json and sql, scoped export, copy, paste, paste name copies: 5 checks, CR-03.7, CR-03.8; the read-only import and export check needs both tasks), `catalog.get` (1, the catalog task) and `layout.auto` (1, CR-03.10).
- Decisions: D1 to D6.
- Files: `crates/dbtablesketch-core/src/search/`, `src/viewing/viewport.rs`, `src/viewing/search_request.rs`, `src/viewing/mod.rs`, `src/viewing/tests.rs`, `src/session/mod.rs`, `src/lib.rs`, `crates/dbtablesketch-core/tests/search_fixtures.rs`, `packages/core-protocol/fixtures/search/`, `apps/web/src/lib/core/ts-core/search-fixtures.test.ts`, `crates/dbtablesketch-core-harness/passing-checks.txt`.
- Pull request: #675 (ready once CI passes on the head commit).
- Open questions: none.
