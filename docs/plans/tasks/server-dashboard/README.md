# server-dashboard The server dashboard (#103, #108, #105, #106: DM-01, DM-08, DM-10, DM-11)

The signed-in user's dashboard on `/` in server mode: one card per diagram from one list request (DM-01), each card with its thumbnail or placeholder, name, description, dialect, table count, star, menu and edited and created times (DM-11); sorting by Last edited, Created or Name; All diagrams or Favorites (DM-10); Edit for the name and description (DM-08); Make a copy, also into another diagram; Delete; thumbnails the editor renders and uploads after a save; a virtualized grid for 500 diagrams; and keyboard and screen reader access. It covers DM-01.1 to DM-01.8, DM-08.1 to DM-08.5, DM-10.1 to DM-10.4 and DM-11.1 to DM-11.6 in `docs/plans/acceptance/02-diagrams-and-storage.md`.

`docs/plans/11-ui-architecture.md` (Routes, `/` in server mode) and `02-feature-inventory.md` (1.2 Diagram management) set the shape. It builds on `docs/plans/archive/server-storage/` (`/api/diagrams` with the list fields of SV-06.12 and the thumbnail routes of SV-06.13 and SV-06.14, `diagram_favorites`), `docs/plans/archive/server-saving/` (`ServerStorage`, the launchpad, DM-07) and the static diagram list's card (PG-08.2), and on `docs/plans/archive/source-code-link/` (the dashboard's source footer, SV-09) and `docs/plans/archive/delete-account/` (deleting an account also deletes its favorites, AC-02).

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue server-dashboard part N from docs/plans/tasks/server-dashboard/README.md.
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
| Worktree | `worktrees/server-dashboard` (runs beside other independent feature worktrees, owner 2026-12-16) | 2026-12-17 |
| Branch | `feat/server-dashboard` from `origin/develop` at `d54bd4cd`; each part pulls it first | 2026-12-17 |
| Commits | `<type>:[#103] summary` (the dashboard's issue for every part) | 2026-12-17 |
| Pull request | #813 (draft; part 10 marks it ready) | 2026-12-17 |
| CI | every part | 2026-12-17 |
| Issues | #103 (DM-01), #108 (DM-08), #105 (DM-10), #106 (DM-11); part sub-issues #803 to #812 under #103 (label `part`) | 2026-12-17 |
| Criteria | DM-01.1 to DM-01.8, DM-08.1 to DM-08.5, DM-10.1 to DM-10.4, DM-11.1 to DM-11.6 (tests name them; the adviser ticks them at the fold) | 2026-12-17 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/server-dashboard`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1, RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Other feature worktrees may run at the same time: stay inside this plan's files; a merge of `develop` into the branch uses `git fetch && git merge origin/develop -m "chore:[#103] merge develop into feat/server-dashboard"`.
- The static mode list (PG-08) keeps working exactly as it is: server-only pieces sit behind `isServerMode`, and the static build's tests stay green. The dashboard reuses the static list's components where they fit (PG-08.2's card look), never a second copy of the same component.
- Feature folder `apps/web/src/lib/features/dashboard/` for the dashboard's state class (rune-based, through context), its card, menu and dialogs; components render props; the server calls go through `ServerStorage` or a small client in `server-api/`, never `fetch` in a component.
- Ports and adapters on the server (AGENTS.md, Architecture): favorites are a `DiagramRepository` method or their own port with both adapters; Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]`, never inside the body; database test files go in `databaseTestFiles`.
- Playwright tests against the server go in `apps/web/tests/server/dashboard-<feature>.spec.ts`, each test on its own fresh server (`server-fixture.ts`) and page; never run Playwright locally. Vitest and Playwright tests name criteria in the title. Test passwords built at run time.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`. App: the changed package's Vitest and `bun run check`.
- No user-visible change until part 10, which adds the `CHANGELOG.md` lines. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/server-dashboard/`.

## Shared result files

- `crates/dbtablesketch-server/src/features/diagrams/` (the favorite routes) and both database adapters.
- `apps/web/src/lib/features/dashboard/` (state, card, menu, dialogs), `apps/web/src/lib/storage/server-storage.ts` (the list fields), `apps/web/src/routes/+page.svelte` (the server branch renders the dashboard).
- `apps/web/tests/server/dashboard-*.spec.ts`.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-favorites-api.md` | opus | #803 | `PUT` and `DELETE /api/diagrams/{diagram_id}/favorite` (204, idempotent, per user, another user's id 404), favorites kept on rename and gone with the diagram and the user (DM-10.1, DM-10.4) |
| 2 | `part-02-dashboard-state.md` | opus | #804 | The list's server fields in `ServerStorage` (description, created, thumbnail revision, favorite), the dashboard state class (sort by Last edited, Created or Name, remembered per browser; All or Favorites from `?view=favorites`), the edited and created time text, and the core refusing an empty name (DM-01.2, DM-08.3 core half, DM-10.3 logic, DM-11.2) |
| 3 | `part-03-cards-and-first-use.md` | opus | #805 | The dashboard on `/` in server mode: one card per diagram from one request, thumbnail or placeholder, name, description, dialect, table count, times, a link that opens the editor (new tab with Ctrl/Cmd or middle click), the first-use state (DM-01.1, DM-01.3, DM-01.4, DM-01.7, DM-11.1) |
| 4 | `part-04-sort-view-and-star.md` | opus | #806 | The sort control, All diagrams or Favorites with its empty text, and the star toggling at once with a toast and rollback on failure (DM-01.2, DM-10.2, DM-10.3) |
| 5 | `part-05-card-menu-and-delete.md` | opus | #807 | The card menu (Open, Open in a new tab, Edit, Make a copy, Delete) from the button and a right-click, and Delete with its question, toast on failure (DM-11.3, DM-01.5) |
| 6 | `part-06-edit-name-and-description.md` | opus | #808 | The Edit dialog saving name and description through the core and SV-06.3, the conflict message, the empty name refused there and in Diagram settings, long names cut with a tooltip, the description's two lines (DM-08.1 to DM-08.5) |
| 7 | `part-07-make-a-copy.md` | opus | #809 | Make a copy from the card and from File > Make a copy on the server build ("Copy of <name>", new ids), and appending into another of the user's diagrams with IM-03's clash choice (DM-11.4, DM-11.6) |
| 8 | `part-08-thumbnails.md` | opus | #810 | The editor renders a WebP thumbnail (at most 640 by 400, the image export in the Online docs style) after a save and uploads it, at most once a minute and once more on leaving, never blocking or changing the save status; the card loads it by revision (DM-01.6, DM-01.7) |
| 9 | `part-09-many-diagrams.md` | opus | #811 | A virtualized grid: with 500 diagrams one list request, fewer than 60 cards in the DOM, thumbnails only for cards in view and the next row, the last diagram reachable (DM-01.8) |
| 10 | `part-10-accessibility-and-ready.md` | opus | #812 | Each card one named link, Tab order link, star, menu, the menu by Enter or Shift+F10 and arrows, axe on the dashboard, first-use state and dialogs; the CHANGELOG lines and the pull request ready (DM-11.5) |

## Status

- [x] Plan drafted 2026-12-17.
- [x] Part 1 Favorites API (DM-10.1, DM-10.4)
- [ ] Part 2 Dashboard state (DM-01.2, DM-08.3, DM-10.3, DM-11.2)
- [ ] Part 3 Cards and first use (DM-01.1, DM-01.3, DM-01.4, DM-01.7, DM-11.1)
- [ ] Part 4 Sort, view and star (DM-01.2, DM-10.2, DM-10.3)
- [ ] Part 5 Card menu and delete (DM-11.3, DM-01.5)
- [ ] Part 6 Edit name and description (DM-08.1 to DM-08.5)
- [ ] Part 7 Make a copy (DM-11.4, DM-11.6)
- [ ] Part 8 Thumbnails (DM-01.6, DM-01.7)
- [ ] Part 9 Many diagrams (DM-01.8)
- [ ] Part 10 Accessibility and ready (DM-11.5)

## Decisions

- D1 (2026-12-17, adviser): the four features are one task on one branch, since every one of them is a piece of the same card and page (the star, the menu, Edit and the times all sit on DM-11's card), and `develop` must never get a dashboard with half its card. Commits use #103 (DM-01); the fold ticks all four features' criteria.

## Handoff

- Done: part 1. `DiagramRepository::set_favorite(owner_user_id, diagram_id, is_favorite, now) -> bool` in both adapters (owner check and `INSERT ... ON CONFLICT DO NOTHING` or `DELETE` in one transaction), `DiagramService::set_favorite`, handlers `add_favorite` and `remove_favorite` on `PUT` and `DELETE /api/diagrams/{diagram_id}/favorite` (204, no body; 404 `not_found` for a missing or another user's diagram; 401 without a session). `NoDiagramRepository` answers `false`. Tests in `crates/dbtablesketch-server/tests/diagram_favorites.rs` (DM-10.1 twice, DM-10.4 twice), added to `databaseTestFiles`; all server tests pass locally on SQLite, clippy and `bun run check` clean. CI: see the head commit.
- Left: parts 2 to 10; part 2 next (the dashboard state; the star in part 4 calls these two routes).
- Decisions: D1. `diagram_list.rs`'s `add_favorite` still writes the row directly, since one test puts a member's favorite on the admin's diagram, which the route refuses; only its doc comment changed.
- Files: `crates/dbtablesketch-server/src/features/diagrams/{repository.rs, service.rs, handlers.rs, routes.rs}`, `src/infrastructure/db/{sqlite.rs, postgres.rs}`, `tests/common/mod.rs`, `tests/diagram_favorites.rs`, `tests/diagram_list.rs`, `scripts/ci/server-tests-on-both-databases.ts`.
- Note for later parts: a fresh worktree needs `bun install`, and `bun run check` needs `apps/web/src/lib/core/wasm-modules/` (git-ignored; `wasm-bindgen` is not installed on this laptop, so part 1 copied the built modules from the main checkout).
- Open questions: none.
