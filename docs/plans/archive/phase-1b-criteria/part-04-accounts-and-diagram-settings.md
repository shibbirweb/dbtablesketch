# Part 4: AC-01, AC-02, DM-03, DM-05, DM-08

## Goal

`docs/plans/acceptance/02-diagrams-and-storage.md` has AC-01 (sign up, profile, manage account), AC-02 (delete account), DM-03 (Save button and autosave on the server), DM-05 (diagram settings) and DM-08 (diagram name and description) with numbered, testable Phase 1b criteria and `Later:` lines for the later-phase pieces.

## Read first

- `README.md` (rules, D1 to D21) and the Handoff (part 3's notes for this part).
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 1 to 15 (header, DM-04) and `## PG-11`, `## PG-17` (the Phase 1 save status and autosave: server mode should feel the same).
- `docs/plans/acceptance/07-platform.md`: only the criteria lines of `## SV-04`, `## SV-05` and `## SV-06` (grep `SV-04\.`, `SV-05\.`, `SV-06\.`): what the server side already covers, so DM and AC criteria point to them instead of repeating them.
- `docs/plans/acceptance/README.md` lines 95 to 135 (status rows; add yours and update the counts line).
- `docs/plans/02-feature-inventory.md` lines 266 to 290 (DM-01 to DM-11) and 540 to 550 (AC-01, AC-02).
- `docs/plans/06-data-model.md` lines 66 to 76 (the diagram settings fields: `default_table_color`, `default_column_type`, `comments_collapsed`, `autosave_seconds` with 300 in server mode, `relationship_style`).
- `docs/plans/11-ui-architecture.md` lines 75 to 90 (routes, `/settings/...`) and 540 to 552 (Dialogs and flows: Diagram settings, Phase 1 name, line notation and defaults; Phase 1b description and autosave).
- `apps/web/src/lib/features/diagrams/diagram-settings-dialog.svelte` lines 1 to 40 (the Phase 1 dialog the server dialog grows from).

## Known facts

- (2026-12-12, adviser) Part 2 and part 3 decided: sign-in and `/login` are SV-04 (D13); passwords 12 to 128 characters (SV-04.10, D12); public sign-up is off on a new instance and `POST /api/auth/sign-up` answers 403 `sign_up_closed` then (SV-05.6, D19); no email in Phase 1b, so no password reset by email and no email verification (D17; `dbtablesketch reset-password` is SV-04.15); saves are conditional on the revision with a 409 `revision_conflict` and Reload or Save as a copy (SV-06.4, SV-06.10, D20); a user sees only their own diagrams (SV-06).
- (2026-12-12, adviser) Later-phase pieces to leave out with a `Later:` line: DM-05's "Generate with AI" description (Phase 4, AI), view access public or private (sharing, Phase 2), team choice (DM-06, Phase 3); DM-03's "autosave is off while real-time collaboration is active" (Phase 3, RT); AC-02's "deletes owned teams" (teams, Phase 3; in Phase 1b it deletes the user's diagrams and sessions).
- (2026-12-12, adviser) DM-03 timing: `06-data-model.md` sets `autosave_seconds` 300 in server mode, while static mode's PG-17.1 saves about a second after editing stops and at least every 20 seconds. Decide which DM-03 follows (recommended: the same as PG-17.1, so the two modes feel alike and less work is lost, with `autosave_seconds` as the most a save may wait; record it and fix `06-data-model.md` if the default changes).
- (2026-12-12, adviser) The existing Diagram settings dialog (Phase 1) has the name and line notation; the dialect changes from the status bar badge (DB-14). DM-05 adds description, autosave on or off and its interval, default table color, default column type and comments collapsed. DM-05's renaming "changes the URL slug": D7 and the routes use `/d/[id]` with UUIDv7 ids; decide whether Phase 1b has slugs at all (recommended: no slug, the URL is `/d/<id>` and renaming never breaks a link; record it and reword the inventory line).
- (2026-12-12, adviser) Account security on top of SV-04: changing the password needs the current password and ends the other sessions (SV-04.9 has sign out everywhere); changing the email needs the password; deleting the account needs the password and a typed confirmation; the last instance admin cannot delete their account (or decide what happens; record it).

## Code

Files: `docs/plans/acceptance/02-diagrams-and-storage.md`, `docs/plans/acceptance/README.md` (status rows for AC-01, AC-02, DM-03, DM-05, DM-08, counts line), `docs/plans/02-feature-inventory.md` and `docs/plans/06-data-model.md` where a decision here changes them, this plan's README.

1. Place the sections in ID order within the file (DM before PG? follow the file's existing order and the README's rule; AC sections at the end, or where the area order puts them).
2. `## AC-01 Sign up, log in, profile, manage account`, `Phase 1b.`: the sign-up page and request when sign-up is open (name, email, password per SV-04.10, signed in afterwards); the closed state (SV-05.6) shown on the page; one account per email (case-insensitive), with a message that does not reveal whether an email exists beyond what sign-up must say; profile page `/settings/account` (name and email changes, with the password for email); password change (current password, ends other sessions); sign out everywhere button (SV-04.9's request); signing in is SV-04 (say so).
3. `## AC-02 Delete account`, `Phase 1b.`: needs the password and a typed confirmation; deletes the user's diagrams and sessions in one transaction; the user is signed out and cannot sign in again; the last instance admin rule; `Later:` teams.
4. `## DM-03 Save button and autosave`, `Phase 1b.` (server mode): Save is always available and saves through SV-06; the save status shows saving, saved and failed as PG-11.3 does; autosave per your timing decision, on by default, switchable in Diagram settings (DM-05); leaving the page with unsaved changes saves or warns; a conflict follows SV-06.10 (point to it); `Later:` real-time.
5. `## DM-05 Diagram settings dialog`, `Phase 1b.`: the server mode dialog adds description, autosave on or off and interval, default table color (a color or auto), default column type with params, comments collapsed; each setting is saved in the document's settings and takes effect at once (a new table gets the default color and column type; comments collapse); renaming per your slug decision; `Later:` AI description, view access, team.
6. `## DM-08 Diagram name and description`, `Phase 1b.`: edited from the dashboard card's menu (Edit opens a modal with name and description) and in DM-05; saved through SV-06; an empty name is refused with a message; long names are cut with an ellipsis on cards and in the editor's title with the full name in a tooltip; the description shows on the card (or say where).
7. Add the status rows and update the counts line. Checks: `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts`, `bun scripts/ci/links.ts`.

## Steps

1. `git pull` on `docs/phase-1b-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#650] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `02-diagrams-and-storage.md` has the five features with unticked, numbered criteria and their Later lines, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs.

- Tick this part in README Status and rewrite README Handoff (criteria added, by ID).
