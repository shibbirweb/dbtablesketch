# Acceptance: Sharing and teams (SH, TM, RT, DS, PR)

Plan: [02-feature-inventory.md](../02-feature-inventory.md#18-sharing-visibility-and-embeds),
decisions: [04-decisions.md](../04-decisions.md#d21-sharing-links-and-embeds), UI:
[11-ui-architecture.md](../11-ui-architecture.md#routes). Rules: [README.md](README.md).

Phase 2 shares diagrams in server mode: a diagram is private or public, a
public one is read through its share id, and it can be embedded and linked
from pull requests and READMEs. Static mode shares a snapshot link (PG-07)
and has none of this (SH-01.9). Teams (TM), real-time (RT), discussions
(DS) and proposals (PR) get their criteria in Phase 3.

## SH-01 Visibility

Phase 2, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#18-sharing-visibility-and-embeds), decision: [D21](../04-decisions.md#d21-sharing-links-and-embeds). Visibility and the share id are stored next to the document, not in it ([06-data-model.md](../06-data-model.md#meta-and-things-outside-the-document)). The owner's routes keep SV-04 and SV-06 as they are; public access is a separate, read-only path.

- [x] SH-01.1 A new diagram is private: `GET /api/diagrams/{diagram_id}` (SV-06.2) and the list (SV-06.12) give the owner `visibility` `private` and `share_id` null. `PUT /api/diagrams/{diagram_id}/visibility` with `{"visibility":"public"}` answers 200 with `visibility` and a `share_id` of 22 URL-safe characters from 16 random bytes; sending it again answers the same share id; any other value answers 422 with the code `invalid_visibility`; the document's `revision` and `updated_at` do not change (a Rust test). (#1014)
- [x] SH-01.2 `GET /api/shared/{share_id}` needs no session and answers 200 with `revision`, `updated_at` and the document exactly as last saved (the bytes SV-06.2 gives the owner), and nothing about the owner: a Rust test finds no owner id, name or email, `is_favorite` or thumbnail field in the body. (#1014)
- [x] SH-01.3 An unknown share id, a malformed one (`abc`, 200 characters) and the share id of a diagram made private again answer 404 with the code `not_found` and the same body, byte for byte; making the diagram public again gives a new share id, and the old one still answers 404 (a Rust test). (#1014)
- [x] SH-01.4 Making a diagram public opens nothing else: for a public diagram, signed out, `/d/<id>` still redirects to `/login?next=/d/<id>` (SV-04.14) and `GET /api/diagrams/{diagram_id}` answers 401; another signed-in user gets 404 `not_found` to `GET`, `PUT` and `DELETE` on the diagram, its thumbnail, its `visibility` and its `share-link` (as SV-06.6); `/api/shared/` answers 405 to `PUT`, `POST`, `PATCH` and `DELETE` (a Rust test with two users). (#1014)
- [x] SH-01.5 `/s/<share id>` opens the shared view signed out: the canvas read-only with pan, zoom, fit, the minimap and selection (the inspector shows a selected table without inputs), the diagram name and Docs (DC-06.1), and no menu bar, Add new toolbar, Share or save state; dragging a table, Delete, Ctrl/Cmd+Z, typing and a double-click change nothing, and the server's revision stays the same (Playwright on the server build, signed out). The design preview gets this screen first for the owner's look. (#1014)
- [x] SH-01.6 The owner opening their own `/s/<share id>` sees the same view with Open in editor, which opens `/d/<id>`; another signed-in user sees the view without it (Playwright with two users). (#1014)
- [x] SH-01.7 The shared view, its docs, the embed (SH-03) and every `/api/shared/` answer send `X-Robots-Tag: noindex`, so a public link is not listed by search engines (a Rust test reads the header on each). (#1014)
- [x] SH-01.8 Deleting a public diagram (SV-06.5) makes its share id answer 404 and deletes its share image (SH-04.3); a Rust test finds no row left holding the share id. (#1014)
- [ ] SH-01.9 In static mode Share in the top bar gives only the snapshot link of PG-07: no visibility choice, Manage access, Embed or Copy as Markdown, and `/s/<anything>` and `/embed/<anything>` show the not found page (Playwright on the static build). (All but the snapshot link in #1014; that comes with PG-07.)

Later: per-diagram roles and team access deciding who opens a private diagram (Phase 3, TM-03 and TM-04).

## SH-02 Manage access dialog

Phase 2, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#18-sharing-visibility-and-embeds), UI: [11-ui-architecture.md](../11-ui-architecture.md#editor-layout) (Share in the top bar). Phase 2 has no teams, so access is the diagram's visibility and its link. The design preview gets the Share menu and its dialogs first for the owner's look.

- [x] SH-02.1 Share in the editor's top bar opens a menu with Manage access, Copy link, Copy as Markdown (SH-04.1) and Embed (SH-03.1); while the diagram is private, Copy link, Copy as Markdown and Embed are disabled with "Make the diagram public to share it." (#1014)
- [x] SH-02.2 Manage access shows General access with Private ("Only you can open it") and Public ("Anyone with the link can view it"); choosing one sends SH-01.1's request at once, and the dialog, the top bar badge (DM-09.1) and, after going back, the dashboard card (DM-09.3) follow without a reload; a failed request puts the choice back and shows the reason in a toast (Playwright with the request failing). (#1014)
- [x] SH-02.3 While the diagram is public the dialog shows its link, `<app url>/s/<share id>`, in a read-only field with Copy, which copies it and says "Link copied"; Share > Copy link does the same from the menu (a test reads the clipboard). (#1014)
- [x] SH-02.4 New link in the dialog asks "Make a new link? The current link and its embeds stop working." and on confirm sends `POST /api/diagrams/{diagram_id}/share-link`, which answers 200 with a new share id (409 with the code `diagram_private` for a private diagram); afterwards the old `/s/` link shows "This diagram is not shared." (Playwright). (#1014)
- [x] SH-02.5 File > Diagram settings (DM-05) gains View access with the same two choices, sent with the same request when Apply is pressed; visibility is not part of the document, so the change is no undo step and leaves no unsaved changes (a test checks the undo stack and the save state). (#1014)
- [x] SH-02.6 The Share menu and Manage access work by keyboard (Enter opens, the arrow keys move, Esc closes and returns focus to Share), the two choices are a labeled radio group, and axe finds no violations in the menu and the dialog (as TH-04.4). (#1014)

Later: inviting people by email with a role, user groups and team access (Phase 3, TM-01, TM-03 and TM-04).

## SH-03 Embeds

Phase 2, server mode, public diagrams only; static mode has no embeds (SH-01.9). Plan: [02-feature-inventory.md](../02-feature-inventory.md#18-sharing-visibility-and-embeds), decision: [D21](../04-decisions.md#d21-sharing-links-and-embeds). The docs embed `/embed/<share id>/docs` (DC-06.3) takes the same headers and the same update rule; the docs view opened on its own (DC-01.4) updates by the same rule. The design preview gets the Embed dialog and the embed's bar first for the owner's look.

- [ ] SH-03.1 Share > Embed opens a dialog with Canvas and Docs (DC-06.3), a preview of the embed and the snippet `<iframe src="<app url>/embed/<share id>" title="<diagram name>" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>` with Copy; the name in `title` is HTML-escaped (a test with a name holding `"` and `<`). (Canvas in #1014; Docs comes with DC-06.3.)
- [x] SH-03.2 `/embed/<share id>` shows only the read-only canvas (SH-01.5's checks) with a small bar: Fit, Zoom out, Zoom in, Full screen and Open in DBTableSketch (the shared view in a new tab); dragging the background pans, the wheel and a pinch zoom, and no top bar, menu or panel shows. (#1014)
- [x] SH-03.3 `/embed/` pages answer `Content-Security-Policy: frame-ancestors *` and no `X-Frame-Options`; every other page (`/`, `/d/<id>`, `/d/<id>/docs`, `/s/<share id>`, `/login`, `/settings/account`) answers `Content-Security-Policy: frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN` (a Rust test reads both on each path). (#1014)
- [x] SH-03.4 A Playwright test serves a page on another origin that frames `/embed/<share id>`, `/s/<share id>` and `/d/<id>`: the embed shows the canvas, pans, zooms and enters full screen (`document.fullscreenElement` is set, Esc leaves it); the browser blocks the other two. (#1014)
- [x] SH-03.5 The embed needs no session: it never requests `/api/auth/session` or an owner route, and works the same with third-party cookies blocked and while the owner is signed in in the same browser (Playwright checks the requests it makes). (#1014)
- [x] SH-03.6 The shared view and the embed check for a save every 30 seconds while the page is visible, and at once when it is shown again, with `GET /api/shared/{share_id}` and `If-None-Match` set to the `ETag` they hold, answered 304 without a body while the revision is the same; a newer revision is drawn without a reload, keeping pan, zoom and selection, and no request is sent while the page is hidden (Playwright with a fake clock: the owner adds a table and saves, and the embed shows it after 30 seconds). (#1014)
- [x] SH-03.7 An embed or shared view of a private diagram, an old share id or a deleted diagram shows "This diagram is not shared." without the app's chrome; one already open shows it at its next check (SH-03.6) after the owner makes the diagram private. (#1014)

Later: live updates while the owner edits, before a save (Phase 3, RT-01).

## SH-04 Links for pull requests and READMEs

Phase 2, server mode, public diagrams. Plan: [02-feature-inventory.md](../02-feature-inventory.md#18-sharing-visibility-and-embeds), decision: [D21](../04-decisions.md#d21-sharing-links-and-embeds). The links are the shared view (SH-01.5), the embed (SH-03) and a preview image the editor writes, since the server draws nothing.

- [x] SH-04.1 Share > Copy as Markdown offers Link, `[<name>](<app url>/s/<share id>)`, and Image with link, `[![<name>](<app url>/api/shared/<share id>/image.png)](<app url>/s/<share id>)`, each with Copy; `[`, `]` and `\` in the name are escaped with a backslash (a test with the name `orders [v2]`). (#1014)
- [x] SH-04.2 When a public diagram is saved, and when a diagram is made public, the editor writes a PNG of the whole diagram with EX-07's PNG writer (Standard scale, light theme, the longer side at most 4096 pixels) and sends it with `PUT /api/diagrams/{diagram_id}/share-image?revision=<n>`, answered 204; a body that is not `image/png` answers 415, one over 5 MiB 413, and a revision older than the stored image's 409 with the code `share_image_outdated`, keeping the stored one (a Rust test, as SV-06.13). (#1014)
- [x] SH-04.3 `GET /api/shared/{share_id}/image.png` needs no session and answers the image with `Content-Type: image/png`, `Cache-Control: no-cache` and an `ETag`, 304 to a matching `If-None-Match`, and 404 `not_found` while there is no image; making the diagram private or deleting it deletes the image, so the old URL answers 404 (a Rust test). (#1014)
- [x] SH-04.4 The served image is the diagram as saved: Playwright makes the online shop fixture public, waits for the upload and compares the image with EX-07's PNG export of the same diagram at the same settings (pixel comparison); after a table is added and saved, the served image shows it. (#1014)
- [x] SH-04.5 A failed or refused image upload does not fail the save: the save status still says saved, and the next save sends the image again (a test with the upload failing once). (#1014)

Later: the links retrievable through the REST API and MCP (Phase 4, AP and MC).
