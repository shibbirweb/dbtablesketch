# Part 2: Render data and viewing requests

## Goal

The Rust core builds render data as the TypeScript core does (sizes, detail levels, geometry, relationship ends) and answers `index.get`, `object.get`, `enums.get`, `render.get` and `view.set`; their conformance checks pass natively and join `passing-checks.txt`.

## Read first

- `README.md` (rules, D1 to D4 and later) and the Handoff (part 1).
- `docs/plans/09-core-interface.md` lines 283 to 364 (Viewing: every request's payload and result, detail levels, stubs for off-screen relationship ends, `view.set` and comment heights).
- `packages/core-protocol/src/render.ts` (136 lines: the render data types) and, in `requests.ts`, the types of these five requests.
- `apps/web/src/lib/core/ts-core/geometry.ts` (153 lines), `render-data.ts` (324: `RenderContext`, `tableRender`, `relationshipRender`, `renderObjects`, `objectsInRect`), `requests/viewing-requests.ts` (186: every viewing request; `viewport.set` and `search` are part 3's, read them only to share code), and `column-type-text.ts` if render data prints column types (part 3 of the editing plan ported a `column_type_text.rs`; reuse it).
- `packages/core-protocol/conformance/checks/viewing-checks.ts` (612 lines): the checks requiring `index.get`, `object.get`, `enums.get`, `render.get` (and `view.set` if one does).
- `crates/dbtablesketch-core/src/geometry.rs` (part 2 of the editing plan ported part of `geometry.ts` for the index entries), `src/session/mod.rs` (`CoreState.view`), `src/core.rs` (request registry), `src/column_type_text.rs`.

## Known facts

- (2026-12-12, adviser) `src/geometry.rs` already holds what `changed` needed for index entries (heights, key column heights); extend it to the whole of `geometry.ts` rather than adding a second geometry module.
- (2026-12-12, adviser) `view.set` keeps `show_comments` for the session across `new` and `open`, and it changes table heights in every later answer (index entries, render data). `CoreState.view` exists for it.
- (2026-12-12, adviser) Render data shapes must equal the TypeScript ones field for field, including number forms (integers stay integers) and key presence; the checks compare with `sameJson`.
- (2026-12-12, adviser) `render.get` reports `progress` for large scopes in the TypeScript core; follow the same threshold and event shape.

## Code

Files: `crates/dbtablesketch-core/src/geometry.rs`, `src/render_data.rs` (or `src/rendering/`: `mod.rs`, `table_render.rs`, `relationship_render.rs`), `src/viewing/` (`mod.rs` with `VIEWING_REQUESTS` chained into the registry, one file per request or grouped as the TypeScript file is), `src/session/mod.rs`, `crates/dbtablesketch-core-harness/passing-checks.txt`, unit tests next to the code, this plan's README.

1. Geometry and render data ported from the TypeScript files with the same constants and rounding.
2. The five requests; capabilities `index.get`, `object.get`, `enums.get`, `render.get`, `view.set`.
3. Run the harness test; add newly passing checks to `passing-checks.txt` (sorted); none listed may fail. In Handoff, list the viewing checks that still wait on `viewport.set` or `search` (part 3).
4. Local checks as in the README rules.

## Steps

1. `git pull` on `feat/rust-core-viewing`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When those requests' checks pass in CI, `passing-checks.txt` has grown and lost nothing, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock`, part 1's fixture and test files and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (the render data module, what `viewport.set` can reuse, the count of passing checks).
