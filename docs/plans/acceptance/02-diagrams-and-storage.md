# Acceptance: Diagrams and storage (DM, PG, VH, AC)

Plan: [02-feature-inventory.md](../02-feature-inventory.md), storage:
[09-core-interface.md](../09-core-interface.md#persistence), UI:
[11-ui-architecture.md](../11-ui-architecture.md#saving-and-recovery). Rules:
[README.md](README.md).

## DM-01 Dashboard listing diagrams

Phase 1b (server mode). Plan: [11-ui-architecture.md](../11-ui-architecture.md#routes) (`/` in server mode), list API: SV-06.6 and SV-06.12. The signed-in user's diagrams as cards (DM-11) on `/`, built from the static diagram list's components (PG-08.2); a signed-out visitor is sent to `/login` (SV-04.14). Favorites are DM-10, creating a diagram is DM-07, editing a card's name and description is DM-08.

- [x] DM-01.1 A signed-in user opening `/` on the server build sees the dashboard with one card for each of their diagrams from one `GET /api/diagrams` request, and never another user's diagrams (Playwright with two users, each with their own diagrams). (#813)
- [x] DM-01.2 The dashboard sorts by Last edited (the default, newest first), Created (newest first) or Name (A to Z, ignoring case); the chosen sort is remembered in that browser and holds after a reload. (#813)
- [x] DM-01.3 A card is a link to `/d/<id>`: a click or Enter opens the diagram in the editor, and Ctrl/Cmd+click or a middle click opens it in a new tab. (#813)
- [x] DM-01.4 A user with no diagrams sees a first-use state, "No diagrams yet", with New diagram (DM-07.1) and Import (DM-07.1 with Import SQL chosen); the first diagram created replaces it with the list. (#813)
- [x] DM-01.5 Delete in a card's menu asks "Delete <name>? This cannot be undone." with Delete and Cancel; Delete sends SV-06.5 and removes the card, Cancel changes nothing, and a failed delete keeps the card and shows the reason in a toast. (#813)
- [x] DM-01.6 After a save, the editor renders a thumbnail of the whole diagram (a WebP at most 640 by 400 pixels, through the image export, EX-07, in the Online docs style) and uploads it with SV-06.13, at most once every 60 seconds while editing goes on and once more for the last save before leaving the editor inside the app; the save request is always sent before the thumbnail is rendered, and a failed render or upload leaves the save status as it is (a test makes the upload fail and finds "Saved"). (#813)
- [x] DM-01.7 A card shows its diagram's thumbnail when the list gives a `thumbnail_revision`, loaded from SV-06.14 with that revision in the URL, so the card shows the new image after a later save; a diagram without one shows a placeholder with its dialect and table count ("7 tables", "Empty diagram" for none). (#813)
- [x] DM-01.8 With 500 diagrams the dashboard makes one list request, keeps fewer than 60 cards in the DOM (the grid is virtualized, as PF-01.3), requests thumbnails only for cards in view and the next row, and scrolling to the end shows the last diagram (Playwright on the server build with 500 seeded diagrams). (#813)

Later: folders and the "All team diagrams" view (Phase 3, DM-02).

## DM-02 Folders

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#12-diagram-management), decision: [D24](../04-decisions.md#d24-teams-and-access). Folders sort the diagrams of one place, Personal or a team (DM-06). They are one level deep and give no rights: who opens a diagram is TM-03. The design preview gets the dashboard with folders first for the owner's look.

- [ ] DM-02.1 New folder on the dashboard makes a folder in the place shown; a name has 1 to 100 characters after trimming, and one the place already has, without regard to case, answers 409 `folder_name_taken`; two places can each have a folder with the same name (a Rust test).
- [ ] DM-02.2 Any member of the team creates, renames and deletes its folders (row B2); an outsider and a guest get 404 on each, as does anybody else on a person's own folders (a Rust test).
- [ ] DM-02.3 Move to folder in a card's menu lists the place's folders and No folder, and is not shown while the place has none; `PUT /api/diagrams/{diagram_id}/folder` needs edit (row A3: 403 below it, 404 with none), answers 422 `folder_not_found` for a folder of another place, and leaves the diagram's `revision` and `updated_at` as they are.
- [ ] DM-02.4 A folder opens at its own URL (`/?team=<team id>&folder=<folder id>`), which a reload keeps, with DM-01.2's sort inside; All diagrams ("All team diagrams" in a team) lists the diagrams of every folder and of none.
- [ ] DM-02.5 A folder shows and counts only the diagrams the person can open: a member without access to two of five diagrams sees "3 diagrams", and no answer holds the names of the other two (a Rust test).
- [ ] DM-02.6 Deleting a folder asks "Delete <name>? Its 5 diagrams stay, without a folder." and deletes no diagram; the count is DM-02.5's, with "Diagrams you cannot open stay too." when there are some.

## DM-03 Save button and autosave

Phase 1b (server mode). Plan: [02-feature-inventory.md](../02-feature-inventory.md#12-diagram-management), settings: [06-data-model.md](../06-data-model.md#settings). The editor's side of saving to the server, timed as static mode's autosave (PG-17.1) so both modes feel the same. What a save request does, conflicts and failed saves are SV-06.9 to SV-06.11; the autosave switch and interval are set in Diagram settings (DM-05.6).

- [x] DM-03.1 In server mode Save (the top bar's save status, File > Save and Ctrl/Cmd+S) is always available, with autosave on or off, and saves through SV-06.3; with no unsaved changes it sends no request and the save status stays "All changes saved". (#773)
- [x] DM-03.2 The save status shows "Saving..." while a save runs, then "Saved" with the time of the last save, as PG-11.3 does; a failed save shows "Not saved" (SV-06.11) and a conflict the SV-06.10 choice (Playwright on the server build). (#773)
- [x] DM-03.3 With autosave on, a diagram with unsaved changes saves itself about a second after editing stops, and at least every `autosave_seconds` while editing goes on (20 seconds on a new diagram); a test with a fake clock counts the save requests for a burst of edits and for 60 seconds of steady editing. (#773)
- [x] DM-03.4 Autosave is on for a new diagram (`autosave_seconds` 20) and is stored in the document's settings, so it holds in every browser that opens the diagram; with autosave off (`autosave_seconds: null`) only Save saves, and the save status says "Unsaved changes" until then. (#773)
- [x] DM-03.5 From the next `format_version`, `autosave_seconds: null` means autosave is off; reading a document of an older version turns `null` into 20 (no app could set it before), and an integer is kept (a core test on the upgrade fixtures, in the TypeScript core and in the Rust core, CR-03). (#773)
- [x] DM-03.6 Leaving the editor inside the app (the logo, File > Close) with unsaved changes saves first when autosave is on and asks Save, Don't save or Cancel when it is off, as PG-08.7; closing the tab is SV-06.11. (#773)
- [x] DM-03.7 Autosave sends one save at a time: edits made while a save runs are sent by the next save with the revision the first save answered, so a burst of edits never gives a 409 from the same tab (a test delays the first response). (#773)

Later: on a server with live editing changes are saved as they are made, and the autosave setting has no effect (Phase 3, RT-07).

## DM-04 Make a copy

Phase 1 (static mode).

- [x] DM-04.1 File > Make a copy creates a new local diagram with the same content, new ids and the name "Copy of ...", and opens it. (#355)
- [x] DM-04.2 Make a copy can instead append the content into another local diagram; name clashes follow IM-03 (keep both or override). (#480)

## DM-05 Diagram settings dialog

Phase 1b. Plan: [11-ui-architecture.md](../11-ui-architecture.md#dialogs-and-flows) (Diagram settings), settings: [06-data-model.md](../06-data-model.md#settings). The Phase 1 dialog (name and line notation) gains the description and the editor defaults in both modes, and autosave in server mode; static mode keeps its autosave switch in the File menu (PG-17.2). The dialect changes from the status bar badge (DB-14), not here.

- [x] DM-05.1 File > Diagram settings shows the name, description, line notation, default table color, default column type, table comments collapsed and, in server mode only, autosave on or off with its interval; the new fields are added to the design preview first and shown to the owner, and the dialog matches it. (#801)
- [x] DM-05.2 Apply writes every changed field into the document (`name`, `description`, `settings`) through the core as one undo step, so one Ctrl/Cmd+Z restores them all; the diagram then has unsaved changes, and after it is saved and reloaded the dialog shows the new values (Playwright on the server build and in static mode). (#801)
- [x] DM-05.3 Default table color offers Auto and the 12 table colors of TB-04.1; after Apply the next new table takes it as TB-04.3 says. (#801)
- [x] DM-05.4 Default column type offers the dialect's types with their params (`varchar(100)`, `decimal(10, 2)`); after Apply a new column and a new table's `id` column use it (CO-18.2, TB-02.1); params the type does not allow (`varchar(0)`) show a message under the field and keep Apply disabled. (#801)
- [x] DM-05.5 Table comments collapsed on makes the diagram open with View > Show comments (CO-12.3) off for everyone who opens it, whatever their remembered choice; off (the default) keeps the remembered choice; applying it changes the canvas at once. (#801)
- [x] DM-05.6 In server mode, autosave has a switch and an interval of 20 seconds (the default), 1 minute or 5 minutes, stored as `autosave_seconds` (20, 60, 300; `null` when off, DM-03.4); a change takes effect at once without a reload (a test with a fake clock). (#773)
- [x] DM-05.7 Renaming never changes the diagram's URL: it stays `/d/<id>`, so a link copied before the rename still opens the diagram afterwards (Playwright on the server build). (#801)

Later: Generate with AI for the description (Phase 4, with the AI features). Later: view access, public or private (Phase 2, DM-09 and SH-01). Later: choosing the team (Phase 3, DM-06).

## DM-06 Several teams

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#12-diagram-management), decision: [D24](../04-decisions.md#d24-teams-and-access). A person can be in any number of teams. The dashboard shows one place at a time: Personal, a team, or Shared with me (TM-06.4). The design preview gets the place switcher and the dialogs first for the owner's look.

- [ ] DM-06.1 A switcher on the dashboard lists Personal, each of the person's teams, Shared with me when there is something in it, and New team; the place is in the URL (`/?team=<team id>`), a reload keeps it, and `/` opens the place used last in that browser, or Personal when it is gone (Playwright with two teams).
- [ ] DM-06.2 `GET /api/diagrams` answers the person's own diagrams as before (SV-06.6), with `?team_id=<id>` the team's diagrams they can open and with `?shared=true` those they are a guest on; a team they are not in answers 404, and no list holds a diagram whose level is none (a Rust test with three users and two teams).
- [ ] DM-06.3 New diagram (DM-07.1), Make a copy (DM-11.4) and Save to account (PG-03.1) ask where to save, with the place shown on the dashboard chosen first, and no question while the person is in no team; `POST /api/diagrams?team_id=<id>` for a team they are not in answers 404 and stores nothing.
- [ ] DM-06.4 Move to in a card's menu and in Diagram settings sends `PUT /api/diagrams/{diagram_id}/place` with a `team_id`, or null for the mover's own Personal: a personal diagram needs its owner, one in a team an owner or admin of that team (rows A4 and A5, 403 otherwise), and a target team the person is not in answers 404; nothing moves on a refusal.
- [ ] DM-06.5 A moved diagram keeps its id, document, revision, versions, discussions (DS-06.7), visibility and share id, and loses its folder, grants, guests and pending invitations; in a team it then has the groups' default grants (TM-05.4) and an admin grant for the mover. The dialog says first how many people lose access ("4 people lose access."), and the public link when there is one (a Rust test, Playwright for the dialog).
- [ ] DM-06.6 A move is all or nothing: a transaction made to fail halfway leaves the place, folder and every grant as they were, and somebody saving at that moment gets either their save stored or a 404 or 403, never a save into the wrong place (a Rust test).
- [ ] DM-06.7 In static mode, and on `/draw`, the diagram list shows no places, teams, folders, invitations or sharing of access, and the static build requests none of their routes (Playwright on the static build).

## DM-07 Launchpad

Phase 1b (server mode). Plan: [11-ui-architecture.md](../11-ui-architecture.md#dialogs-and-flows) (New diagram). The launchpad is the dashboard's New diagram flow: it asks how the diagram starts, creates it on the server and opens the editor. An empty diagram then shows the first-run card of CV-24.1, so there is no second start screen in the editor. Static mode keeps its list's New diagram dialog (DB-01.1) and Open (PG-09.1).

- [x] DM-07.1 New diagram on the dashboard opens a dialog with the name, the dialect (MySQL by default, DB-01.1) and how to start: Empty (the default), Import SQL, DBML or schema.rb ("Import SQL" below, #942) or Open a file (`.dbts.json`); Create stays disabled while the name is empty after trimming spaces (DM-08.3). (#773)
- [x] DM-07.2 Create with Empty creates a new document with the name and dialect on the server (SV-06.1, revision 1) before the editor opens, then opens `/d/<id>`, which shows the "Start your diagram" card (CV-24.1) unless it was hidden in that browser; a reload opens the same diagram and the dashboard lists it (Playwright on the server build). (#773)
- [x] DM-07.3 Create with Import SQL creates the empty diagram as DM-07.2 does and opens the editor with the Import dialog (IM-01) open for pasting or uploading SQL; applying it fills the diagram, and Cancel leaves the empty diagram. (#773)
- [x] DM-07.4 Open a file takes a `.dbts.json` file, fills the name and the dialect from the document and creates it on the server as it is (SV-06.1); a document whose `id` already exists (409 `diagram_exists`) is created again with a new id, so opening the same file twice gives two diagrams; a file the server refuses (SV-06.7) shows the reason in the dialog and creates nothing. (#773)
- [x] DM-07.5 Dropping a `.dbts.json` file on the dashboard opens the dialog with Open a file and that file chosen, and dropping a `.sql`, `.dbml` or `schema.rb` file opens it with Import SQL and that file waiting in the Import dialog. (#773)
- [x] DM-07.6 When creating fails (a network error or a 5xx), the dialog stays open with the reason and the entered values, and no editor opens. (#773)

Later: starting from a template (Phase 5, TP-01).

## DM-08 Diagram name and description

Phase 1b. Plan: [02-feature-inventory.md](../02-feature-inventory.md#12-diagram-management), fields: [06-data-model.md](../06-data-model.md). The name and description are document fields, edited in the editor through Diagram settings (DM-05) and on the dashboard (DM-01, server mode) through the card's menu.

- [x] DM-08.1 Edit in a diagram card's menu on the dashboard opens a dialog with the name and the description; Save loads the diagram, changes both through the core and saves it with SV-06.3, and the card shows the new name and description without a reload (Playwright on the server build). (#813)
- [x] DM-08.2 When the diagram changed since the dashboard loaded (SV-06.4's 409), the Edit dialog says "This diagram was changed elsewhere. Reload the dashboard and try again." and saves nothing. (#813)
- [x] DM-08.3 A name that is empty after trimming spaces is refused in the Edit dialog and in Diagram settings: Save and Apply stay disabled and the field says "A diagram needs a name."; the core refuses such a name too, so no document is saved with one (a core test). (#801)
- [x] DM-08.4 A name too long for its place is cut with an ellipsis on the diagram card and in the editor's top bar, and the full name shows in a tooltip there (a test with a 120 character name checks the cut and the tooltip text). (#813)
- [x] DM-08.5 The description shows on the diagram card under the name, at most two lines and then cut with an ellipsis, with the full text in a tooltip; an empty description shows nothing and leaves no empty space. (#813)

## DM-09 Visibility badge

Phase 2 (server mode); static mode has no visibility (SH-01.9). Plan: [02-feature-inventory.md](../02-feature-inventory.md#12-diagram-management), visibility: [SH-01](05-sharing-teams.md#sh-01-visibility). The design preview gets the badge first for the owner's look.

- [x] DM-09.1 A public diagram shows a Public badge with a globe icon beside its name in the editor's top bar, and a private one shows none; the badge appears and goes at once when the visibility changes (SH-02.2), without a reload (Playwright on the server build). (#1014)
- [x] DM-09.2 The badge is a button named "Public diagram, manage access" that opens Manage access (SH-02.2) on a click, Enter or Space. (#1014)
- [x] DM-09.3 Each dashboard card shows Public or Private (DM-11's Later line) from a `visibility` field the list (SV-06.12) gains, so the dashboard loads no document for it, and the card's screen reader name (DM-11.5) gains it ("orders, MySQL, 7 tables, public, edited 5 minutes ago"); a Rust test reads the field and Playwright finds both badges. (#1014)
- [x] DM-09.4 In static mode neither the diagram list nor the editor shows a visibility badge (Playwright on the static build). (#1014)

## DM-10 Favorite diagrams

Phase 1b (server mode). Plan: [02-feature-inventory.md](../02-feature-inventory.md#12-diagram-management), stored next to the document: [06-data-model.md](../06-data-model.md#meta-and-things-outside-the-document). Favorites belong to a user, are kept on the server and are shown on the dashboard (DM-01).

- [x] DM-10.1 `PUT /api/diagrams/{diagram_id}/favorite` and `DELETE /api/diagrams/{diagram_id}/favorite` answer 204 and can be sent twice with the same result; the list's `is_favorite` (SV-06.12) follows them for that user only, and another user's diagram id answers 404 `not_found` (a Rust test with two users). (#813)
- [x] DM-10.2 The star on each card (a button named "Add to favorites" or "Remove from favorites", with `aria-pressed`) toggles the favorite at once; a failed request puts the star back and shows the reason in a toast, and the state holds after a reload (Playwright on the server build). (#813)
- [x] DM-10.3 The dashboard shows All diagrams or Favorites; Favorites lists only starred diagrams in the chosen sort (DM-01.2), the choice is in the URL (`/?view=favorites`) so a reload keeps it, and with no favorites it says "Star a diagram to find it here." (#813)
- [x] DM-10.4 A favorite stays after the diagram is renamed and is removed with the diagram (SV-06.5) and with the user's account (AC-02): a Rust test finds no favorite rows left for a deleted diagram or user. (#813)

## DM-11 Diagram cards

Phase 1b (server mode). Plan: [02-feature-inventory.md](../02-feature-inventory.md#12-diagram-management). What one card on the dashboard (DM-01) shows and offers; it looks like the static diagram list's card (PG-08.2). The name and description rules are DM-08.4 and DM-08.5, the star is DM-10.2.

- [x] DM-11.1 A card shows the thumbnail or placeholder (DM-01.7), the name, the description, the dialect, the table count, the star, a menu button, "Edited <time>" and "Created <time>", from SV-06.12's list fields. (#813)
- [x] DM-11.2 Edited and created times read "just now" under a minute, then "5 minutes ago", "3 hours ago", "yesterday", "4 days ago", and a date ("2 Dec 2026") from 7 days on; the tooltip shows the exact local date and time (a test with a fake clock checks each step). (#813)
- [x] DM-11.3 The card's menu holds Open, Open in a new tab, Edit (DM-08.1), Make a copy (DM-11.4) and Delete (DM-01.5), in that order, from the menu button and from a right-click on the card. (#813)
- [x] DM-11.4 Make a copy in the card's menu, and File > Make a copy in the editor on the server build, create a new diagram on the server (SV-06.1) with the same content, new ids and the name "Copy of <name>", as DM-04.1; from the card the dashboard shows the copy and stays, and from the editor the copy opens. (#813)
- [x] DM-11.5 Each card is one link named for screen readers with its name, dialect, table count and edited time ("orders, MySQL, 7 tables, edited 5 minutes ago"); Tab reaches each card's link, star and menu button in order with focus visible, the menu opens with Enter or Shift+F10 and works with the arrow keys, and axe finds no violations on the dashboard, its first-use state and its dialogs (as TH-04.4). (#813)
- [x] DM-11.6 On the server build, Make a copy can instead append the content into another of the user's server diagrams, chosen from a list of their diagrams; name clashes follow IM-03 (keep both or override), and the target diagram is saved through SV-06 as one new revision, as DM-04.2 does for local diagrams. (#813)

Later: the Public or Private badge (Phase 2, DM-09 and SH-01). Later: a read-only state when access lapses (Phase 3, TM-03).

## PG-01 Server playground without an account

Phase 2, server mode; static mode is the playground already (PG-08 to PG-11, PG-17, Phase 1). Plan: [02-feature-inventory.md](../02-feature-inventory.md#13-no-account-playground-static-mode), decision: [D22](../04-decisions.md#d22-playground-and-snapshot-links), routes: [11-ui-architecture.md](../11-ui-architecture.md#routes). The playground is the static build's diagram list and editor served by the server under `/draw`: diagrams live in this browser's storage and are never sent to the server unless the user shares a snapshot (PG-07) or saves to an account (PG-03).

- [x] PG-01.1 Signed out on the server build, `/draw` opens without a redirect (a new exception to SV-04.14, as `/login`) and shows the browser diagram list of static mode's `/` (PG-08.2) with New, Open and drop a file; `/draw/d/<id>` opens the editor on that browser diagram, and a signed-in user opens both too (Playwright on the server build). (#988)
- [x] PG-01.2 The editor on `/draw/d/<id>` is the full editor: Playwright runs the static build's steps on it signed out (add a table and a column, draw a relationship, undo, import SQL, export SQL, Save) and gets the same results as on the static build. (#988)
- [x] PG-01.3 Saving on `/draw` works as in static mode: the first-visit question (PG-11.4), Save and Save as to This device, Browser or Download (PG-11.1), autosave (PG-17) and the recovery draft written after every change (PG-08.3); a test edits, closes the page without saving, reopens `/draw` and is offered the change back. (#988)
- [x] PG-01.4 The playground sends no diagram to the server: Playwright records every request while it creates, edits, saves and reloads a diagram on `/draw` and finds only the app's static files, `GET /api/playground` (PG-01.5) and `GET /api/instance/public` (the source link every page shows, SV-09.3), never `/api/diagrams`, and the signed-in user's server diagrams are not in the `/draw` list. (#988)
- [x] PG-01.5 The instance setting `playground_open` (on by default, SV-05's page and request) closes the playground when turned off: `/draw` then redirects as every other page (SV-04.14, or to `/` when signed in), `POST /api/snapshots` answers 403 with the code `playground_closed`, and `/login` hides its "Try without an account" link to `/draw`, which it shows while open. `GET /api/playground` needs no session and answers `open` and `table_cap` (PG-02.1) only, so SV-05.7's answer stays as it is (a Rust test for each, Playwright for the link). (#1035)

## PG-02 Optional table cap in the playground

Phase 2, server mode `/draw` only; a static build and signed-in server diagrams have no cap. Plan: [02-feature-inventory.md](../02-feature-inventory.md#13-no-account-playground-static-mode), decision: [D22](../04-decisions.md#d22-playground-and-snapshot-links). An optional instance setting, off by default (AGENTS.md: optional limits are admin settings).

- [x] PG-02.1 The instance setting `playground_table_cap` is null (no cap) on a new instance and takes a whole number from 1 to 10000; any other value answers SV-05.3's 422 with the field error, and `GET /api/playground` answers the saved value (a Rust test). (#988)
- [x] PG-02.2 With a cap of 3, a playground diagram with 3 tables refuses a fourth from the toolbar, the `T` shortcut, paste, duplicate and import, as one refused step that changes nothing, and says "This instance allows 3 tables per diagram in the playground. Save it to an account to add more." with Save to account (PG-03.1) (Playwright on the server build with the setting on). (#988)
- [x] PG-02.3 With the cap on, opening a file, a `#ddl=` link (PG-04) or a snapshot copy (PG-07.5) that holds more tables than the cap opens nothing and shows the same message, and `POST /api/snapshots` with more tables than the cap answers 422 with the code `table_cap`, read from the document by the Rust core (a Rust test and Playwright). (#1035)
- [x] PG-02.4 With the setting off, a playground diagram of 500 tables (the large fixture) adds, imports and opens without a message, and a diagram moved to an account (PG-03) is never capped (Playwright on the server build). (#988)

## PG-03 Save a playground diagram to an account

Phase 2, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#13-no-account-playground-static-mode), decision: [D22](../04-decisions.md#d22-playground-and-snapshot-links), server storage: [SV-06](07-platform.md#sv-06-server-storage-with-autosave). The design preview gets the button and its sign-in step first for the owner's look.

- [x] PG-03.1 The editor on `/draw/d/<id>` shows Save to account in the top bar and in the File menu; signed out it opens `/login` with `next` set to `/draw/d/<id>?move=1` (SV-04.1, with the link to `/sign-up` while sign-up is open, SV-05.6), and after signing in or signing up the playground opens again and moves the diagram at once (Playwright on the server build, signing in and signing up). (#988)
- [x] PG-03.2 Moving sends the browser diagram to `POST /api/diagrams` (SV-06.1) under its own id, or under a new id when that answers 409 `diagram_exists`, then removes it from browser storage and opens `/d/<id>` with "Saved to your account"; the server copy is byte for byte the browser document apart from the id (a test compares them). (#988)
- [x] PG-03.3 A failed move (network error, 5xx, 413 `diagram_too_large`) keeps the browser diagram and its unsaved changes, stays on `/draw/d/<id>` and shows the reason (Playwright with the request failing). (#988)
- [x] PG-03.4 Unsaved changes are moved too: the document sent is the editor's current one, not the last browser save; a diagram linked to a file (PG-09.5) is moved with its file left on disk and the link dropped (Playwright). (#988)

Later: choosing a team to save into (Phase 3, DM-06 and TM-01).

## PG-04 Open a diagram from a link

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#13-no-account-playground-static-mode), decision: [D22](../04-decisions.md#d22-playground-and-snapshot-links), routes: [11-ui-architecture.md](../11-ui-architecture.md#routes). The link's data is in the URL hash, which a browser never sends to a server, and is read in the browser by the core. Links work on the static app's address (`/app/#ddl=...` on GitHub Pages) and on a server's `/` and `/draw`.

- [x] PG-04.1 `#ddl=<url-encoded SQL>` opens a new diagram with the SQL imported and laid out (CV-05.2) in the dialect `?driver=` names (`mysql`, `mariadb`, `pgsql`, `sqlsrv`, `sqlite`, DB-05.1), or the detected one without it (IM-02.1); the import log (IM-04.1) shows its warnings and skipped statements, and an unknown `driver` value falls back to detection with a notice. (#975)
- [x] PG-04.2 `#dbml=<url-encoded DBML>` opens a new diagram read by DBML import (IM-09), and `#gh=<url-encoded GitHub address>` one read through the GitHub source (IM-16) with its messages (IM-16.5); `?driver=` sets the dialect for both. (#975)
- [x] PG-04.3 `#patch=<url-encoded JSON>` holds `{ "ops": [...] }`, a list of the core's `apply` operations (Editing, [09-core-interface.md](../09-core-interface.md)) with ids the link chooses, and opens a new diagram with them applied as one step; the core gives every object a new id and keeps the references between operations, and a table without a position is laid out (CV-05.2). One fixture adds tables, columns, a relationship, a group and a sticky note, and a link with a failing operation names its index (`details.op_index`) and opens nothing. (#975)
- [x] PG-04.4 A link opens a new diagram and never changes one that exists: in static mode and on `/draw` a browser diagram not saved yet (PG-11.4, PG-17.4), and on a server's `/` signed in a draft that is created on the server only by its first Save (SV-06.1); signed out on a server's `/`, the link opens on `/draw` instead (Playwright on both builds). (#988)
- [x] PG-04.5 After a link opens, the hash is removed from the address bar, so a reload opens no second diagram; text that cannot be read shows its error with line and column, a link with no known key or with two shows "This link could not be opened.", and neither creates a diagram. (#975)
- [x] PG-04.6 The link's data never reaches the server: Playwright opens a `#ddl=` link holding a marker string on the server build and finds the marker in no request's address or body; text larger than the import limit (IM-06.2) is refused with its message. (#975)

Later: the published patch contract, `/schema-patch-contract.json`, and AI prompts that write these links (Phase 4, AL-01 and AL-03).

## PG-05 Optional expiry for snapshot links

Phase 2, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#13-no-account-playground-static-mode), decision: [D22](../04-decisions.md#d22-playground-and-snapshot-links). An optional instance setting, off by default; static mode's links hold the diagram and cannot expire. Tests run the server with a clock the test controls.

- [x] PG-05.1 The instance setting `snapshot_expiry` is off on a new instance; while it is off, a snapshot opens after any time (a Rust test moves the clock on two years). (#1035)
- [x] PG-05.2 While it is on, a snapshot never opened expires 30 days after it was made, and each opening (`GET /api/snapshots/{snapshot_id}`) moves its expiry to a year after that opening: a Rust test opens one at day 29 and finds it open at day 393 and expired at day 395. (#1035)
- [x] PG-05.3 An expired snapshot answers 410 with the code `snapshot_expired`, its document is deleted (a test finds no document left for the id), and `/snapshot/<id>` says "This snapshot link has expired." (Playwright with the clock moved). (#1035)
- [x] PG-05.4 Every snapshot stores its expiry from the day it is made whether the setting is on or not, so turning the setting on expires only snapshots past their date by these rules (a Rust test turns it on after 40 days). (#1035)

## PG-06 Imports without an account

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#13-no-account-playground-static-mode). Paste and upload are Phase 1 (IM-01); GitHub is IM-16.

- [x] PG-06.1 Signed out on `/draw`, the import dialog's paste, upload and GitHub sources each import into a playground diagram (one fixture each, GitHub answered by fixtures), and no request goes to `/api/` other than the two of PG-01.4 (Playwright on the server build). (#988)
- [x] PG-06.2 On the static build the same three sources import into a browser diagram with the network blocked except for the GitHub fixtures, and the quick tools pages (IM-12) open and create a diagram signed out on both builds (Playwright on both builds). (#988)

## PG-07 Snapshot links without an account

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#13-no-account-playground-static-mode), decision: [D22](../04-decisions.md#d22-playground-and-snapshot-links). A snapshot link shares a frozen copy: later edits never change it. With an account, the live link is SH-02.3's `/s/<share id>`. The design preview gets the snapshot dialog and the snapshot view first for the owner's look.

- [x] PG-07.1 In static mode Share in the top bar opens Snapshot link (SH-01.9), which copies `<app url>/#snapshot=<data>`, the `.dbts.json` compressed with `deflate-raw` and written in base64url; opening it in a new page opens a new browser diagram not saved yet whose document equals the shared one apart from its id (a Vitest round trip and Playwright reading the clipboard). (#1035)
- [x] PG-07.2 A link longer than 64000 characters is not offered: the dialog says "This diagram is too large for a link." and offers Save as > Download (PG-11.1) to send the file instead (a test with the large fixture). (#1035)
- [x] PG-07.3 On `/draw`, signed in or not, Share offers Create snapshot link, which sends the document to `POST /api/snapshots` without a session; it answers 201 with a `snapshot_id` of 22 URL-safe characters from 16 random bytes, and the dialog shows and copies `<app url>/snapshot/<snapshot id>`. A body that is not a D7 document answers 422 `invalid_document` (read by the Rust core, as SV-06.7), a larger one SV-05.8's 413, and more than 30 snapshots in an hour from one client address (SV-04.12) answer 429 with `Retry-After` (a Rust test with a fake clock). (#1035)
- [x] PG-07.4 A snapshot never changes: `/api/snapshots/` answers 405 to `PUT`, `PATCH` and `DELETE`, an edit after creating the link leaves `GET /api/snapshots/{snapshot_id}` answering the bytes that were sent, and Create snapshot link again gives a new id (a Rust test and Playwright). (#1035)
- [x] PG-07.5 `/snapshot/<snapshot id>` opens signed out as SH-01.5's read-only view with the date it was taken and Open a copy, which opens the copy on `/draw` as a browser diagram (signed out) or as a draft in the editor (signed in, PG-04.4); an unknown or malformed id answers 404 `not_found`, and the page and `GET /api/snapshots/` send `X-Robots-Tag: noindex` and SH-03.3's framing headers for pages that are not embeds (Playwright and a Rust test). (#1035)
- [x] PG-07.6 In the editor on `/d/<id>` Share is SH-02's menu and has no snapshot link; a static build sends no request to `/api/snapshots` (Playwright on both builds). (#1035)

## PG-08 Save to browser storage

Phase 1.

- [x] PG-08.1 Save (Ctrl/Cmd+S) writes the diagram to IndexedDB; reloading the page and opening it from the list restores it exactly. (#350)
- [x] PG-08.2 The diagram list shows every saved diagram with name, dialect, table count and last saved time, sorted by last saved; diagrams can be renamed and deleted (with confirmation). (#346)
- [x] PG-08.3 A recovery draft is written shortly after every change; after a crash or a closed tab, reopening the diagram offers to restore the unsaved changes. (#355)
- [x] PG-08.4 Leaving the page with unsaved changes asks for confirmation. (#355)
- [x] PG-08.5 When browser storage is full or blocked, saving shows a clear message and offers Save as instead (PG-11.1, which replaced Save to file). (#350)
- [x] PG-08.6 Opening a diagram that is already open in another tab opens it read-only with a banner; "Edit here" takes over editing, and the first tab turns read-only. (#355)
- [x] PG-08.7 File > Close and the logo in the top bar take the user back to the diagram list; with unsaved changes the editor first asks to Save, Don't save or Cancel, and Cancel stays in the editor (owner request 2026-12-01). (#382)
- [x] PG-08.8 The first Save asks the browser to keep the app's storage (`navigator.storage.persist()`), so the browser does not clear saved diagrams to free disk space; if the browser says no, the diagram list shows a short note that the browser may clear saved diagrams and suggests saving a file with Save as (owner request 2026-12-02). (#480)
- [x] PG-08.9 Opening the app without a diagram link reopens the diagram that was open last; the logo and File > Close still go to the diagram list, and a diagram that no longer exists opens the list (owner request 2026-12-03). (#480)

## PG-09 Open, upload and save to file

Phase 1.

- [x] PG-09.1 File > Open, drag and drop onto the page, and the list's Open button accept `.dbts.json`, `.sql`, `.dbml` and Rails `schema.rb` files (`.dbml` and `schema.rb` since #942).
- [x] PG-09.2 Save writes `.dbts.json` back to the opened (linked) file where the File System Access API exists (Chrome, Edge), and Save as > Download downloads a file elsewhere (Firefox, Safari). (#350)
- [x] PG-09.3 The saved file is pretty-printed with stable key order, so saving an unchanged diagram twice produces identical files. (#350)
- [x] PG-09.4 A file with a newer `format_version` than the app knows opens read-only with a warning (with CR-06). (#489)
- [x] PG-09.5 Where the File System Access API exists (Chrome, Edge), a diagram opened from a `.dbts.json` file or saved with Save as > This device is linked to that file: the file handle is kept in browser storage with the diagram, so the link survives a reload, a closed tab and an app update (owner request 2026-12-02). (#480)
- [x] PG-09.6 Save (Ctrl/Cmd+S) on a linked diagram writes the linked file as well as browser storage, in the PG-09.3 format. The first Save after a reload asks the browser's write permission; if it is refused or the file is gone (moved or deleted), browser storage is still saved and a message says the file was not written and offers Save as. (#480)
- [x] PG-09.7 Before writing a linked file, Save checks whether the file changed on disk since the app last read or wrote it; if it did, the editor asks to Overwrite, Open the file's version or Cancel, and never overwrites it silently. (#480)
- [x] PG-09.8 A linked diagram shows its file name in the diagram list and the editor's File menu; File > Unlink file stops writing to the file (the file stays on disk), and Save as to another file moves the link there. The new menu items and the file name are added to the design preview first and shown to the owner. Firefox and Safari have no linked files: Save writes browser storage and Save as > Download downloads, as in PG-09.2. Save as > This device asks for a folder and writes the file in it, and the top bar shows the linked folder and file name (`Projects/orders.dbts.json`); a file opened or dropped from the computer shows only its file name, since browsers never tell a page a file's folder path (owner, 2026-12-06). (#480)
- [x] PG-09.9 Save on a linked file asks for write permission on the click itself, before the diagram is serialized, so the browser's permission prompt is never blocked; the recovery draft (PG-08.3) is kept until the file is written and removed after (owner request 2026-12-03). (#480)
- [x] PG-09.10 File > Open offers This device (a file) and Browser (the diagram list). With unsaved changes it asks whether to open the diagram in this window (Save, Don't save or Cancel first) or in a new window; dropping a file with Shift held opens it in a new tab. (#480)

## PG-11 Save as dialog

Phase 1 (owner request 2026-12-03). The dialog, the save status and the
first-visit question are added to the design preview first and shown to
the owner.

- [x] PG-11.1 File > Save as (Ctrl/Cmd+Shift+S, replacing Save to file) opens a dialog with the file name, the format (`.dbts.json`) and where to save: This device (a linked file, PG-09.5), Browser (browser storage, PG-08) or Download. Where the File System Access API is missing, This device is hidden and Download is offered instead. (#480)
- [x] PG-11.2 The place used last is selected the next time the dialog opens, and the file name starts as the diagram's name; saving moves the diagram's save place to the chosen one. (#480)
- [x] PG-11.3 The top bar's save status says whether there are unsaved changes or all changes are saved, and where; clicking it saves, or opens Save as when the diagram has never been saved. (#480)
- [x] PG-11.4 On the first visit, before anything is saved, the app asks where new diagrams are saved (This device or Browser) or Decide later (the work stays as a recovery draft until saved); the answer is remembered, can be changed in settings, and the question can be turned off. (#480)

## PG-17 Autosave for browser and linked files

Phase 1 (owner request 2026-12-03).

- [x] PG-17.1 A diagram saved to the browser or to a linked file saves itself about a second after editing stops, and at least every 20 seconds while editing goes on; the save status (PG-11.3) shows each save. (#480)
- [x] PG-17.2 Autosave is on by default and switches off in the File menu (remembered in this browser); when it is off, Save works by hand as before. (#480)
- [x] PG-17.3 Autosave never asks for file permission by itself: after a reload, a linked file waits for one click on the save status or Save to resume, while browser storage keeps saving. (#480)
- [x] PG-17.4 Autosave never overwrites a file changed on disk (PG-09.7), pauses while the diagram is read-only (PG-08.6), and turns off for a diagram that has never been saved. (#480)

## PG-10 Static mode on GitHub Pages

Phase 1.

- [x] PG-10.1 The static app is deployed under `/dbtablesketch/app/`; deep links such as `/dbtablesketch/app/d/<id>` load the editor. (#496)
- [x] PG-10.2 Static mode never calls a server other than its own static files (but GitHub when the user imports from a GitHub address, IM-16.3), until the user connects a cloud storage provider (PG-12 to PG-15, after the stable release) or installs the app (PG-18). The app prefetches its on-demand code after start, so with the network blocked once the app has loaded, every Phase 1 feature still works. (#496)
- [x] PG-10.3 Help > About shows the version and channel and links the source code and docs. (#489)

## VH-01 Tag a version

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#17-version-history), decision: [D23](../04-decisions.md#d23-version-history), data model: [06-data-model.md](../06-data-model.md#meta-and-things-outside-the-document). A version is a named copy of a saved document with an optional note, kept until the user deletes it; it is not one of SV-06's revisions, not a snapshot link (PG-07) and not shared through `/snapshot/`. The app has no Save dropdown (the save status is a button, PG-11.3), so tagging lives in File and the History panel. The design preview gets the Tag a version dialog first for the owner's look.

- [x] VH-01.1 File > Tag a version, the History panel's Tag a version button (VH-02.1) and the command palette's Tag a version open a dialog with Name (required, 1 to 100 characters after trimming) and Note (optional, at most 2000 characters); Tag is disabled while the name is empty, and Cancel or Escape tags nothing (Playwright on both builds). (#950)
- [x] VH-01.2 Tagging with unsaved changes saves first, as Save does (PG-08.1 in static mode, DM-03.1 in server mode), and a static diagram never saved asks PG-11's Save as first; so a version is always a saved document: a test edits, tags and finds the edit in the version's document. (#950)
- [x] VH-01.3 In server mode Tag sends `POST /api/diagrams/{diagram_id}/versions` with `name`, `note` and the `revision` just saved; the server copies its own stored document of that revision and answers 201 with `version_id` (UUIDv7), `name`, `note`, `revision`, `created_at` and `author` (the user's display name). A `revision` other than the stored one answers 409 `revision_conflict`, and an empty or too long name or note 422 `invalid_version`; neither stores a version (Rust tests on the router). (#907)
- [x] VH-01.4 In static mode, and on `/draw` (PG-01), a version is stored in browser storage beside its diagram with the same fields and no author, and is still listed after a reload; deleting the diagram from the list deletes its versions, and Save to file, Save as > Download and snapshot links (PG-07) write the current diagram only, never its versions (Vitest on the browser storage adapter, Playwright on the static build). (#950)
- [x] VH-01.5 Saving and autosave never change or remove a version: after 20 versions and 50 saves all 20 are listed with documents byte for byte as tagged, and only Delete version (VH-02.3) removes one; in server mode deleting the diagram (SV-06.5) deletes its versions, and `GET` on them then answers 404 (a Rust test and a Vitest test on the browser storage adapter). (#907)

Later: versions shared with a team and tagged by its members (Phase 3, TM-01). Later: an automatic version before a proposal is applied (Phase 4, VH-07).

## VH-02 History panel

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#17-version-history), decision: [D23](../04-decisions.md#d23-version-history). The History tab of the right panel (NV-04). The design preview gets the panel first for the owner's look.

- [x] VH-02.1 The History tab lists the diagram's tagged versions newest first, each with its name, its note below it, the date and time it was tagged in the user's locale and, in server mode, its author; autosave revisions (SV-06) never appear. With no versions it says "No versions yet." and shows Tag a version (Playwright on both builds). (#950)
- [x] VH-02.2 In server mode the panel reads `GET /api/diagrams/{diagram_id}/versions`, which answers the versions newest first with `version_id`, `name`, `note`, `revision`, `created_at` and `author` and without documents; another user's diagram id answers 404, the same body as an id that does not exist, as SV-06.6 (a Rust test). (#907)
- [x] VH-02.3 Each version has a menu with Open preview (VH-03), Restore (VH-04), Compare with current (VH-05) and Delete version; Delete version asks to confirm and removes it from the list, from browser storage in static mode and with `DELETE /api/diagrams/{diagram_id}/versions/{version_id}` (204, then 404 on `GET`) in server mode. (#950, Compare with current in #956)
- [x] VH-02.4 The list works from the keyboard: Tab reaches it, Up and Down move between versions, Enter opens the preview, Shift+F10 or the menu key opens the version's menu, and a screen reader hears each row as "<name>, tagged <date>" (a Vitest component test). (#950)

## VH-03 Preview a version

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#17-version-history), routes: [11-ui-architecture.md](../11-ui-architecture.md#routes). The design preview gets the preview's bar first for the owner's look.

- [x] VH-03.1 Open preview opens `/d/<id>/versions/<version id>` in a new tab: the version's canvas read-only as SH-01.5's shared view (pan, zoom, fit, the minimap and selection), with a bar saying "Version <name>, tagged <date>", Restore and Compare with current; dragging a table, Delete, Ctrl/Cmd+Z, typing and a double-click change nothing (Playwright on both builds). (#950, Compare with current in #956)
- [x] VH-03.2 The preview takes no tab lock (PG-08.6) and saves nothing: the diagram stays editable in the first tab, and browser storage and the server's revision are the same after the preview is closed (Playwright, two pages). (#950)
- [x] VH-03.3 In server mode `GET /api/diagrams/{diagram_id}/versions/{version_id}` answers the version's document exactly as tagged (a test tags the online shop fixture, edits and saves the diagram, and compares the bytes); an unknown version id, or another user's diagram, answers 404 `not_found`, and in static mode an unknown version id shows the not found page. (#950)

## VH-04 Restore a version

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#17-version-history), decision: [D23](../04-decisions.md#d23-version-history). Restore overwrites the current diagram and keeps every other version and revision.

- [x] VH-04.1 Restore asks "Restore <name>? The diagram is replaced by this version." with "Tag the current diagram first" checked, Restore and Cancel; with it checked the current diagram is first tagged "Before restoring <name>" (as VH-01.2, saving first), and Cancel changes nothing (Playwright on both builds). (#950)
- [x] VH-04.2 Restore replaces the open document with the version's (tables, columns, relationships, groups, notes, layout, name and settings) and keeps the diagram's id, as one undo step "Restore version" that Ctrl/Cmd+Z undoes; after it the document serializes equal to the version's apart from `meta.updated_at` (a core session test). (#950)
- [x] VH-04.3 Restore saves at once: browser storage in static mode (and a linked file, as Save does, PG-09), and in server mode a `PUT` with the current `base_revision` that gives a new revision; earlier revisions and versions stay as they were, and a 409 goes through SV-06.10's choice (Playwright on both builds). (#950)
- [x] VH-04.4 A version tagged in an older `format_version` is read through the upgrade steps (06-data-model.md, File format) when previewed or restored, and stored versions are never rewritten; a version newer than the app reads opens read-only and Restore is disabled with "This version was tagged by a newer app." (a test with the format version fixtures). (#950)

## VH-05 Canvas compare mode

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#17-version-history), core: `diff` in [09-core-interface.md](../09-core-interface.md#tools), decision: [D23](../04-decisions.md#d23-version-history). The design preview gets compare mode first for the owner's look.

- [x] VH-05.1 The core's `diff` of two documents lists the added, changed and removed tables, columns, indexes, relationships, enums, checks, groups and notes by id: an object with the same id and a new name is a rename, a change, never a removal and an addition; a change of position, size, color or collapsed state alone is layout and not listed. Proven on fixture pairs, each with its expected diff in a JSON file, in the Rust core (CR-03). (#956)
- [x] VH-05.2 Compare with current (VH-02.3, VH-03.1) opens compare mode: the newer side drawn read-only, added tables and columns in green, changed ones in amber, removed ones drawn at their old position in red with their names struck through, and a bar with a legend and the counts ("3 added, 2 changed, 1 removed"); a pixel comparison on the online shop fixture pair in both themes. (#956)
- [x] VH-05.3 The bar's Previous and Next step through the changes in the diff's order, locating each object on the canvas as CV-08.1 does, a removed one too. (#956)
- [x] VH-05.4 Compare mode edits and saves nothing and compares the open document with its unsaved changes; Exit compare or Escape returns to the editor with the document, its undo history and its save state as they were (a Playwright test edits, compares, exits and undoes). (#956)

## VH-06 Version history of a public diagram

Phase 2, server mode; static mode has no public diagrams (SH-01.9). Plan: [02-feature-inventory.md](../02-feature-inventory.md#17-version-history), sharing: [SH-01](05-sharing-teams.md#sh-01-visibility), decision: [D23](../04-decisions.md#d23-version-history). Read through the share id (D21), never through `/api/diagrams/`.

- [x] VH-06.1 The shared view `/s/<share id>` has History, which lists the versions' names and the dates they were tagged and nothing else: no author, no note, no Tag a version, Restore or Delete version (Playwright on the server build, signed out). (#1014)
- [x] VH-06.2 `GET /api/shared/{share_id}/versions` answers `version_id`, `name` and `created_at` for each version and never `note`, `author` or `revision`, and `GET /api/shared/{share_id}/versions/{version_id}` answers the version's document; once the diagram is private or has a new link, both answer 404 `not_found` for the old share id, and both send `X-Robots-Tag: noindex` (Rust tests). (#1014)
- [x] VH-06.3 A version opened from the shared view shows at `/s/<share id>/versions/<version id>` read-only as VH-03.1 with Compare with current (VH-05) and without Restore; the embed (SH-03) shows no history (Playwright on the server build, signed out). (#1014)

## VH-08 Compare two versions side by side

Phase 2, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#17-version-history), decision: [D23](../04-decisions.md#d23-version-history). The list view of compare mode (VH-05), from the same `diff`. The design preview gets it first for the owner's look.

- [x] VH-08.1 Compare mode's bar switches between Canvas and List; List shows two columns, the base on the left and the other side on the right, with a row for each added, removed or changed table and, inside a changed table, its added, removed, renamed and changed columns, indexes and relationships ("email renamed to email_address", "price: decimal(8,2) to decimal(10,2)"); unchanged tables are hidden until Show unchanged is on (a Vitest component test on a fixture pair). (#956)
- [x] VH-08.2 Each side is the current diagram or any version, chosen in two selectors at the top of the bar, and Swap exchanges them, which turns the added rows into removed ones and the reverse (a Vitest test). (#956)
- [x] VH-08.3 The list and the canvas read the same `diff` result, so their counts are the same on every fixture pair (a test over the VH-05.1 fixtures). (#956)

Later: generate a migration from the difference between two versions (Phase 5, VH-09).

## AC-01 Sign up, log in, profile, manage account

Phase 1b (server mode). Plan: [02-feature-inventory.md](../02-feature-inventory.md#29-accounts), routes: [11-ui-architecture.md](../11-ui-architecture.md#routes). Signing in, sessions and the password rule are SV-04 (SV-04.1 to SV-04.10); whether sign-up is open is SV-05.5 and SV-05.6. There is no email in Phase 1b, so no email check on sign-up and no password reset by email; the operator resets a password with SV-04.15. Tests run the real router with a test `AppState` unless a criterion names Playwright.

- [x] AC-01.1 While sign-up is open (SV-05.5), `/sign-up` asks for a name, an email and a password; submitting it creates a user with the role `member`, signs them in (SV-04.4's cookie) and opens the dashboard (Playwright on the server build). (#757)
- [x] AC-01.2 `POST /api/auth/sign-up` with an empty name, an invalid email or a password that breaks SV-04.10 answers 422 with the field errors and creates no user; while sign-up is closed it answers SV-05.6's 403 before reading the body. (#757)
- [x] AC-01.3 One account per email: an email is stored trimmed and compared without regard to case, so signing up with ` Ana@Example.com ` when `ana@example.com` exists answers 409 with the code `email_taken` ("An account with this email already exists.") and creates no user; each 409 counts toward SV-04.11's per address limit, so sign-up cannot be used to test many emails. (#757)
- [x] AC-01.4 `/sign-up` needs no session (SV-04.14 lets it through, as `/login`); a signed-in user opening `/login` or `/sign-up` is sent to the dashboard. (#757)
- [x] AC-01.5 `/settings/account` shows the user's name and email; `PATCH /api/account` changes the name, and changes the email only with the right `current_password`, answering 422 with the code `wrong_password` otherwise and 409 `email_taken` for another account's email; the page shows the saved values after a reload (Playwright on the server build). (#757)
- [x] AC-01.6 Changing the password (`POST /api/account/password`) needs the current password (422 `wrong_password` otherwise) and a new one that meets SV-04.10; it keeps the session that made the change and deletes every other session of the user, so a second browser's cookie answers 401 afterwards. (#757)
- [x] AC-01.7 A wrong `current_password` on `/settings/account` counts as a failed sign-in for SV-04.11, so 5 wrong tries answer 429 there as on `/login`. (#757)
- [x] AC-01.8 `/settings/account` has Sign out (SV-04.9's sign-out) and Sign out everywhere (SV-04.9's request, after a confirmation); both end on `/login` (Playwright on the server build). (#757)

Later: a confirmed email and password reset by email (Phase 3, AC-05 and AC-06). Later: user management by the instance admin (Phase 3, SV-10).

## AC-02 Delete account

Phase 1b (server mode). Plan: [02-feature-inventory.md](../02-feature-inventory.md#29-accounts). In Phase 1b an account owns its diagrams and sessions; the instance admin (SV-03) is the only admin and there is no user management yet, so the admin cannot delete their account.

- [x] AC-02.1 Delete account on `/settings/account` opens a dialog that says how many diagrams will be deleted ("This deletes your account and your 3 diagrams. This cannot be undone."), asks for the password and for the user's email typed out, and keeps Delete disabled until the typed email matches (Playwright on the server build). (#785)
- [x] AC-02.2 `DELETE /api/account` with the right `password` and `confirmation` equal to the user's email answers 204, deletes the user, their diagrams and their sessions in one transaction and clears the cookie; a wrong password answers 422 `wrong_password` (counted as in AC-01.7), a wrong confirmation 422 `confirmation_mismatch`, and neither deletes anything. (#785)
- [x] AC-02.3 The deletion is all or nothing: a test that fails the transaction after the diagrams are deleted finds the user, every diagram and every session still there. (#785)
- [x] AC-02.4 After the deletion the user's cookies from every browser answer 401, signing in with the old email answers SV-04.3's `invalid_credentials`, and the user's diagram ids answer 404 `not_found` to anyone. (#785)
- [x] AC-02.5 The instance admin cannot delete their account: `/settings/account` shows "The instance admin cannot delete their account." in place of the Delete account button, and `DELETE /api/account` for the admin answers 409 with the code `last_admin` and deletes nothing. (#785)

Later: the teams of a deleted account (Phase 3, TM-01.9), and the admin's own account once there is a second admin (Phase 3, SV-10.4).

## AC-05 Password reset by email

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#29-accounts), decision: [D25](../04-decisions.md#d25-email-single-sign-on-and-the-audit-log). Needs email (SV-11). The operator's `reset-password` command (SV-04.15) stays. The design preview gets both pages first for the owner's look.

- [ ] AC-05.1 While email is on, `/login` shows Forgot password, which opens `/forgot-password`; while it is off, the link is not there, `/forgot-password` says "This instance does not send email. Ask its admin to reset your password.", and `POST /api/auth/password-reset` answers 409 `email_not_configured`. `/forgot-password` and `/reset-password` open signed out (added to SV-04.14's exceptions).
- [ ] AC-05.2 `POST /api/auth/password-reset` with an `email` answers the same 202, byte for byte, for an address with an account, without one, with a suspended one and with one that has no password; the request itself looks up no account, which happens after the answer, so its time tells nothing either (a service test counts the repository's calls before the answer).
- [ ] AC-05.3 An account with a password gets one mail with the link `<public url>/reset-password#<token>`, built from `DBTABLESKETCH_PUBLIC_URL` also when the request names another `Host`; an account without a password (TM-08) gets a mail that names the provider and holds no link; an unknown address and a suspended account get no mail (a Rust test with the fake SMTP server of SV-11.8).
- [ ] AC-05.4 The token has 32 random bytes, the table holds only its SHA-256 hash, it works once and for 1 hour, and a newer request replaces it; a used, expired, replaced or unknown token, and one of an account suspended since, answer 404 `reset_link_not_found` with one body; two requests using it at once give one 200 and one 404 (a Rust test with a fake clock).
- [ ] AC-05.5 Setting the new password follows SV-04.10, ends every session of the account, sets its email as confirmed (AC-06.1), signs nobody in and opens `/login` with "Your password is changed. Sign in with it."; the account then gets AC-06.7's notice (Playwright on the server build).
- [ ] AC-05.6 At most 3 reset mails go to one address in an hour, and further requests still answer 202; 20 requests from one client address (SV-04.12) in 15 minutes answer 429 with `Retry-After` from then on, the same for known and unknown addresses (a Rust test with a fake clock).

## AC-06 Email notifications

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#29-accounts), decision: [D25](../04-decisions.md#d25-email-single-sign-on-and-the-audit-log). Needs email (SV-11); without it `/settings/account` and the settings navigation show none of this. The kinds are a registry; this feature brings `diagram_shared` and `invitation_accepted`, both on by default. The design preview gets the settings page first for the owner's look.

- [ ] AC-06.1 `/settings/account` shows whether the email is confirmed and has Send confirmation; its link `/confirm-email#<token>` works once, for 24 hours, only for the address it was sent to and only in a session of the same account: signed in as somebody else it answers 404 `confirmation_not_found` and confirms nothing, and signed out the page asks to sign in first and keeps the link. The table holds only the token's hash, and at most 3 such mails go out in an hour for one account (a Rust test).
- [ ] AC-06.2 Changing the email (AC-01.5) makes it unconfirmed and voids open confirmation and reset links of the account (a Rust test).
- [ ] AC-06.3 A direct grant (TM-04) mails the person it is for, and an accepted invitation (TM-01.3, TM-06.2) the person who made it; nobody gets a mail about what they did themself, and an unconfirmed address or a suspended account gets none (a Rust test for each case).
- [ ] AC-06.4 The level is read again just before sending: a person whose level on the diagram is none by then gets no mail. The mail names the person who acted, the diagram and the level, and holds a link and nothing from inside the diagram.
- [ ] AC-06.5 `/settings/notifications` has a switch for each kind; a kind turned off sends nothing from the next event on, and the choice survives a reload (Playwright and a Rust test).
- [ ] AC-06.6 Every notification ends with a link that turns its kind off: `/unsubscribe#<token>` works signed out and changes nothing until the button is pressed, and with an `https` public URL the mail has the `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers of RFC 8058, whose `POST` without cookie or `Origin` answers 200 and turns off that kind for that account only. A changed token answers 404, and no such token can do anything else.
- [ ] AC-06.7 A changed or reset password, a changed email (to the old address) and a connected or disconnected provider (TM-08.6) always send a notice, to unconfirmed addresses too, without a switch or an unsubscribe link; it names the instance and what happened, and holds no token (a Rust test).

Later: notifications about discussions (Phase 3, DS-09).
