# Part 5: DM-01, DM-07, DM-10, DM-11

## Goal

`docs/plans/acceptance/02-diagrams-and-storage.md` has DM-01 (dashboard listing diagrams), DM-07 (launchpad for new, empty diagrams), DM-10 (favorite diagrams) and DM-11 (diagram cards) with numbered, testable Phase 1b criteria and `Later:` lines for the later-phase pieces.

## Read first

- `README.md` (rules, D1 to D28) and the Handoff (part 4's notes for this part).
- `docs/plans/acceptance/02-diagrams-and-storage.md`: `## DM-03`, `## DM-05`, `## DM-08` (part 4's style and what Edit and the description already cover) and `## PG-08` (the static mode diagram list: name, dialect, table count, last saved, rename and delete with confirmation, PG-08.2).
- `docs/plans/acceptance/07-platform.md`: the criteria lines of `## SV-06` (grep `SV-06\.`): the diagram API, `GET /api/diagrams` (SV-06.6) and delete (SV-06.5).
- `docs/plans/acceptance/01-canvas-editor.md` lines 182 to 187 (CV-24 first-run tips: the empty-diagram card from the design preview).
- `docs/plans/acceptance/README.md` lines 95 to 140 (status rows; add yours and update the counts line).
- `docs/plans/02-feature-inventory.md` lines 266 to 290 (DM-01, DM-02, DM-07, DM-10, DM-11 and their neighbors).
- `docs/plans/11-ui-architecture.md` lines 75 to 90 (routes: `/` is the dashboard in server mode, with folders, favorites, sort and cards) and the New diagram row of Dialogs and flows (grep `New diagram`).
- `apps/web/src/lib/features/diagrams/`: only the file list and the first 15 lines of `diagram-list-state.svelte.ts`, `sample-diagram-card.svelte` and `new-diagram-dialog.svelte` (what the static list and the New diagram dialog already do, to reuse rather than redesign).

## Known facts

- (2026-12-12, adviser) Later-phase pieces: DM-02 folders and "All team diagrams" (Phase 3, teams); DM-11's Public or Private badge (sharing, Phase 2, SH) and "a read-only state when access lapses" (sharing or teams); DM-06 team choice (Phase 3). The routes table names folders on the dashboard; folders are DM-02, not Phase 1b, so leave them to a `Later:` line.
- (2026-12-12, adviser) Part 4 decided: Edit (name and description) in the card's menu (DM-08.1) and the description on the card, at most two lines (DM-08.5); so `GET /api/diagrams` (SV-06.6) needs `description`, and the cards need created and edited dates (DM-11). Add what the list needs with a new SV-06 criterion (next free number), not by rewording SV-06.6, or with a DM-01 criterion that names the fields; say which in Decisions.
- (2026-12-12, adviser) Preview thumbnails (DM-01): D3's image row says the browser renders images. Decide how a thumbnail is made and stored (recommended: the editor renders a small WebP of the diagram on save through the existing image export and uploads it with the save or right after; the server stores it next to the diagram and serves it; a diagram without one shows a placeholder with its table count). Record it; the thumbnail must never block or fail a save.
- (2026-12-12, adviser) DM-07 launchpad: a new, empty diagram in server mode. CV-24.1 already shows a "Start your diagram" card on an empty diagram in both modes. Decide what the launchpad adds (recommended: the launchpad is the New diagram flow from the dashboard: name, dialect, and start empty, from a template if templates exist in Phase 1b, or from an import of SQL or a file; then the editor opens with CV-24's card), so the two do not duplicate. Check whether templates (TP) are in Phase 1b (`03-feature-scope.md`); if not, a `Later:` line.
- (2026-12-12, adviser) DM-10 favorites: per user, stored on the server; a star on each card toggles it; a Favorites filter or section on the dashboard; favorites survive reloads and are not visible to other users.

## Code

Files: `docs/plans/acceptance/02-diagrams-and-storage.md`, `docs/plans/acceptance/07-platform.md` (only if you add an SV-06 criterion for the list fields or thumbnails), `docs/plans/acceptance/README.md` (status rows for DM-01, DM-07, DM-10, DM-11, counts line), plan docs a decision here changes (`11-ui-architecture.md` routes or flows, `02-feature-inventory.md` lines), this plan's README.

1. Place the sections in ID order with part 4's DM sections.
2. `## DM-01 Dashboard listing diagrams`, `Phase 1b.`: signed-in users land on `/` with their diagrams (SV-06.6); each card shows the thumbnail (or placeholder), name, dialect, table count if available; sort by last edited (default), created or name, remembered; an empty dashboard shows a first-use state with New diagram and Import; delete from the card's menu with confirmation (SV-06.5 is the API); opening a card opens `/d/<id>`; the list stays fast at 500 diagrams (decide a testable number: for example the dashboard renders 500 diagrams in under 1 second in the CI performance job, or the list is paged; record it); thumbnails per your decision; `Later:` folders.
3. `## DM-07 Launchpad`, `Phase 1b.`, per your decision: what the New diagram flow asks, what it creates (a diagram saved through SV-06 with the chosen name and dialect), where it lands, and how it relates to CV-24; `Later:` templates if not Phase 1b.
4. `## DM-10 Favorite diagrams`, `Phase 1b.`: star toggles, persisted per user on the server (a criterion for the API: add or remove, only the owner's own), the dashboard's Favorites filter or section, and that favorites follow a rename and disappear with a deleted diagram.
5. `## DM-11 Diagram cards`, `Phase 1b.`: created and edited dates (relative with the exact time in a tooltip), the description (DM-08.5), the card's menu (Open, Edit, Make a copy if DM-04 applies in server mode, Delete), keyboard reachable and named for screen readers (TH-04's rules); `Later:` Public or Private and the lapsed access state.
6. Add the status rows and update the counts line. Checks: `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts`, `bun scripts/ci/links.ts`.

## Steps

1. `git pull` on `docs/phase-1b-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#650] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `02-diagrams-and-storage.md` has the four features with unticked, numbered criteria and their Later lines, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs.

- Tick this part in README Status and rewrite README Handoff (criteria added, by ID).
