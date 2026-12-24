# Acceptance: Sharing and teams (SH, TM, RT, DS, PR)

Plan: [02-feature-inventory.md](../02-feature-inventory.md#18-sharing-visibility-and-embeds),
decisions: [04-decisions.md](../04-decisions.md#d21-sharing-links-and-embeds), UI:
[11-ui-architecture.md](../11-ui-architecture.md#routes). Rules: [README.md](README.md).

Phase 2 shares diagrams in server mode: a diagram is private or public, a
public one is read through its share id, and it can be embedded and linked
from pull requests and READMEs. Static mode shares a snapshot link (PG-07)
and has none of this (SH-01.9). Phase 3 adds teams (TM), private embeds
(SH-05), real-time (RT) and discussions (DS), in server mode only: static
mode shows none of it and does not mention it. Who may do what is one set
of tables, the rights matrix in
[D24](../04-decisions.md#d24-teams-and-access); criteria name its rows (A1
to A5, B1 to B6, C1 and C2). Proposals (PR) get their criteria in Phase 4.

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

Later: each change is saved as it is made, so the check of SH-03.6 shows it without a Save (Phase 3, RT-07).

## SH-04 Links for pull requests and READMEs

Phase 2, server mode, public diagrams. Plan: [02-feature-inventory.md](../02-feature-inventory.md#18-sharing-visibility-and-embeds), decision: [D21](../04-decisions.md#d21-sharing-links-and-embeds). The links are the shared view (SH-01.5), the embed (SH-03) and a preview image the editor writes, since the server draws nothing.

- [x] SH-04.1 Share > Copy as Markdown offers Link, `[<name>](<app url>/s/<share id>)`, and Image with link, `[![<name>](<app url>/api/shared/<share id>/image.png)](<app url>/s/<share id>)`, each with Copy; `[`, `]` and `\` in the name are escaped with a backslash (a test with the name `orders [v2]`). (#1014)
- [x] SH-04.2 When a public diagram is saved, and when a diagram is made public, the editor writes a PNG of the whole diagram with EX-07's PNG writer (Standard scale, light theme, the longer side at most 4096 pixels) and sends it with `PUT /api/diagrams/{diagram_id}/share-image?revision=<n>`, answered 204; a body that is not `image/png` answers 415, one over 5 MiB 413, and a revision older than the stored image's 409 with the code `share_image_outdated`, keeping the stored one (a Rust test, as SV-06.13). (#1014)
- [x] SH-04.3 `GET /api/shared/{share_id}/image.png` needs no session and answers the image with `Content-Type: image/png`, `Cache-Control: no-cache` and an `ETag`, 304 to a matching `If-None-Match`, and 404 `not_found` while there is no image; making the diagram private or deleting it deletes the image, so the old URL answers 404 (a Rust test). (#1014)
- [x] SH-04.4 The served image is the diagram as saved: Playwright makes the online shop fixture public, waits for the upload and compares the image with EX-07's PNG export of the same diagram at the same settings (pixel comparison); after a table is added and saved, the served image shows it. (#1014)
- [x] SH-04.5 A failed or refused image upload does not fail the save: the save status still says saved, and the next save sends the image again (a test with the upload failing once). (#1014)

Later: the links retrievable through the REST API and MCP (Phase 4, AP and MC).

## SH-05 Embeds of private diagrams for signed-in viewers

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#30-our-additions), decision: [D24](../04-decisions.md#d24-teams-and-access) (Private embeds). SH-03's embeds of public diagrams stay as they are and still never look at the session (SH-03.5); this is a second page for diagrams that are not public. The design preview gets the signed-out embed and the connecting window first for the owner's look.

- [ ] SH-05.1 For a private diagram, Share > Embed (SH-03.1) is no longer disabled (SH-02.1) and offers "Private embed, for people with access" with the snippet of SH-03.1 pointing at `<app url>/embed/d/<diagram id>`; a public diagram's snippet stays `/embed/<share id>`, and DC-06.4's rule for docs embeds stays.
- [ ] SH-05.2 `GET /embed/d/<diagram id>` without a token answers the same page, byte for byte, for a private diagram, a public one and an id that does not exist, with SH-03.3's embed headers and SH-01.7's `noindex`; it shows "Sign in to see this diagram." with Sign in, and no diagram name (a Rust test compares the bodies).
- [ ] SH-05.3 Sign in opens a window at `/connect-embed`, which signs the person in when they are not (SV-04.1), sends the token to the frame and closes, and the frame then shows the read-only canvas with SH-03.2's bar: Playwright frames the page on another origin, with third-party cookies blocked, signed in and signed out. `/connect-embed` itself cannot be framed: it answers SH-03.3's headers for every other page (a Rust test).
- [ ] SH-05.4 `POST /api/diagrams/{diagram_id}/embed-tokens` needs a session and row A1: 201 with a token of 32 random bytes, of which the table holds only the SHA-256 hash, 404 `not_found` with the level none and 401 without a session; the connecting window posts the token only to its own origin, so a page on another origin that opens `/connect-embed` itself receives no message (Playwright).
- [ ] SH-05.5 The token, sent as `Authorization: Bearer`, opens only `GET /api/embedded-diagrams/{diagram_id}` of its own diagram, which answers what SH-01.2 answers; another diagram's id answers 404, and every other `/api/` route that needs a user answers 401 to it (a Rust test over the route table of TM-03.1).
- [ ] SH-05.6 A token answers 401 after 8 hours, and at the next request once its session has ended (sign-out, sign-out everywhere, SV-10's suspend); once the person's level is none it answers 404. The frame checks as SH-03.6 does and then goes back to "Sign in to see this diagram." or shows "You do not have access to this diagram." (a Rust test with a fake clock, Playwright for the message).

Decided 2026-12-25 (D26): private embeds have no live connection. Changes are saved as they are made (RT-07.1), so the check of SH-05.6 shows them within 30 seconds.

## TM-01 Teams, members and invitations

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D24](../04-decisions.md#d24-teams-and-access). Teams are free, and there is no limit on teams or members. Sending an invitation by email comes with the email features of this phase; here every invitation is a link to copy. `/settings/teams` lists a person's teams and `/settings/teams/<team id>` manages one; the design preview gets both and the invitation page first for the owner's look.

- [ ] TM-01.1 `POST /api/teams` with a `name` (1 to 100 characters after trimming, else 422 with the field error) answers 201 to any signed-in user, who becomes its owner, and makes the group Everyone (TM-05.1); `GET /api/teams` lists only the teams the person is in, each with their role (a Rust test with two users).
- [ ] TM-01.2 `POST /api/teams/{team_id}/invitations` with `email` and `role` (`member` or `admin`, else 422 `invalid_role`) answers 201 with the link `<app url>/invite#<token>` and `expires_at` 7 days on; the answer has the same fields and status whether or not the email has an account, the link is never answered again, the table holds only the token's SHA-256 hash, and inviting the same email again replaces the earlier invitation (a Rust test).
- [ ] TM-01.3 `/invite` opens signed out (added to SV-04.14's exceptions), reads the token after the `#` and shows the team's name, the inviter's name, the role and the invited email with Sign in and Create account; after either, Join adds the person and opens the team's diagrams; the token is in no URL the server receives (Playwright reads every request's URL).
- [ ] TM-01.4 An invitation is accepted only by an account with the invited email (compared as AC-01.3): another account gets 403 `invitation_email_mismatch` and joins nothing, and the page says which email was invited and offers Sign out. A person whose email matches a pending invitation finds no trace of it in any answer without the link (a Rust test reads `GET /api/teams` and `GET /api/auth/session`).
- [ ] TM-01.5 Create account on `/invite` makes the account with the invited email, which cannot be changed there, also while public sign-up is closed (SV-05.5); with the instance setting `invitations_create_accounts` off and sign-up closed it answers 403 `sign_up_closed` and makes no user, and an email that has an account answers AC-01.3's 409, counted the same way.
- [ ] TM-01.6 A used, expired, replaced, revoked or unknown token, and one whose inviter could no longer make that invitation (an admin made a member again, a suspended account), answers 404 `invitation_not_found` with one body, byte for byte; two requests accepting the same invitation at once give one 200, one 404 and one membership (a Rust test with a fake clock).
- [ ] TM-01.7 After a member is removed or leaves, their next request to the team or to a diagram they reached through it answers 404; their direct grants, group memberships and the invitations they made for the team or its diagrams are gone, and the diagrams they created are still there for the team; joining again brings no old grant back (a Rust test).
- [ ] TM-01.8 `DELETE /api/teams/{team_id}` with `confirmation` equal to the team's name answers 204 and deletes the team, its diagrams with everything stored beside them, folders, groups, grants and invitations in one transaction; a wrong confirmation answers 422 `confirmation_mismatch`, and a transaction made to fail halfway leaves everything. The dialog says how many diagrams go ("This deletes the team and its 12 diagrams. This cannot be undone.").
- [ ] TM-01.9 Deleting an account (AC-02.2) also deletes the teams where the person is the only member, which its dialog names; while they are the only owner of a team with other members it answers 409 `last_owner` with those teams' names and deletes nothing; diagrams they created in other teams stay, without a creator.

Later: teams filled from a claim of the identity provider (Phase 3, TM-10).

## TM-02 Team roles

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D24](../04-decisions.md#d24-teams-and-access) (rows B1 to B6). The roles are owner, admin and member; the inventory's second admin role differed only in billing.

- [ ] TM-02.1 A Rust test sends every request of rows B1 to B6 as an outsider, a guest of one of the team's diagrams, a member, an admin and an owner, and gets the matrix's answer each time: 404 `not_found` for the first two, equal to the answer for a team that does not exist, 403 `forbidden` where the role is too low, with nothing changed in the database.
- [ ] TM-02.2 An owner or admin of the team has the level admin on every diagram in it without a grant, also on one created by somebody else with Everyone set to none; made a member again, their next request has only what grants give them (a Rust test).
- [ ] TM-02.3 An admin who tries to make an owner, or to change the role of an owner or remove one, gets 403 `forbidden`; so does an admin or a member who tries to raise their own role.
- [ ] TM-02.4 A team always has an owner: the last one leaving, being removed or becoming admin or member answers 409 `last_owner` and changes nothing; two owners who demote each other at the same moment give one 200 and one refusal, and one owner is left (a Rust test on SQLite and PostgreSQL).
- [ ] TM-02.5 A member who creates a diagram in the team gets a direct admin grant on it, and has no level on a colleague's diagram except through a grant.
- [ ] TM-02.6 `/settings/teams/<team id>` shows members with name, email and role; a member sees the list and Leave team, an admin also Invite, Remove, the role choice for non-owners and the pending invitations with Revoke, an owner also Delete team and the owner role; it works by keyboard and axe finds no violations (Playwright with the three roles).

## TM-03 Access levels on a diagram

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D24](../04-decisions.md#d24-teams-and-access) (Levels, rows A1 to A5). One function of the server works out a person's level, and every diagram route asks it. For a person without any grant, SV-06.6 and SH-01.4 hold unchanged.

- [ ] TM-03.1 A Rust test sends every request under `/api/diagrams/{diagram_id}` with each of the five levels and gets the answer of rows A1 to A5: 404 `not_found`, equal to the answer for an unknown id, with none, and 403 `forbidden` with a level that is too low, with nothing changed in the database. The test reads the routes from the router's own table, so a route without a row fails it.
- [ ] TM-03.2 The level is the highest of its sources: a person with a direct view grant, a group at comment and another group at edit can save; without the second group they get 403 on saving, and without any of the three 404 on reading (a Rust test over each source in D24's table).
- [ ] TM-03.3 `GET /api/diagrams/{diagram_id}` and each entry of the list carry `access` (`view`, `comment`, `edit` or `admin`) for the person asking.
- [ ] TM-03.4 With view or comment, `/d/<id>` opens the editor read-only with a "View only" or "Can comment" badge: SH-01.5's checks for the canvas, and in Code mode the text cannot be changed; Save, Tag a version, Restore and Import are disabled, while Docs, Export, Make a copy and History work; with edit, Manage access and the visibility in Diagram settings are not offered (Playwright with a person for each level).
- [ ] TM-03.5 When a person's level drops to view or comment while they have unsaved changes, the next save answers 403, nothing is stored, and the editor turns read-only with "You can no longer edit this diagram.", keeping their changes on screen with Save as a copy (SV-06.10) and Export; when it drops to none the save answers 404 and the editor says "You no longer have access to this diagram." with the same two ways out (Playwright).
- [ ] TM-03.6 A dashboard card shows the level when it is view or comment, and its menu leaves out what the level does not allow (Edit below edit, Delete below admin); a card open in the browser whose access has ended says so when used and goes with the next reload. Open in editor on the shared view (SH-01.6) shows to everybody whose level is not none, and to no other signed-in user.
- [ ] TM-03.7 The instance admin gets 404 on a diagram and a team they have no part in, on every route (TM-03.1's test with that person), and making a diagram public gives nobody a level: a signed-in stranger still gets 404 under its diagram id.
- [ ] TM-03.8 Migrating a database from before teams makes every diagram personal to its owner with no grants: a Rust test on a database of the last release finds the same list and the same refusals for two users before and after, on SQLite and PostgreSQL.

## TM-04 Grants to members and user groups

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D24](../04-decisions.md#d24-teams-and-access). Manage access (SH-02) gains People and groups above General access. A grant here is for a diagram in a team, to its members and groups; other people are guests (TM-06). The design preview gets the dialog first for the owner's look.

- [ ] TM-04.1 `PUT /api/diagrams/{diagram_id}/access/users/{user_id}` and `.../access/groups/{group_id}` with `level` (`view`, `comment`, `edit` or `admin`) answer 200, and sending the same again changes nothing; `DELETE` on either answers 204, also when there is none; each holds from that person's next request (a Rust test).
- [ ] TM-04.2 Another `level` answers 422 `invalid_level`; a user who is neither in the diagram's team nor already its guest (TM-06.5), a user id that does not exist and a group of another team answer 422 `not_in_team`, with one body for the first two, and store nothing; a personal diagram has no team, so only its guests can be named there.
- [ ] TM-04.3 `GET /api/diagrams/{diagram_id}/access` lists the direct grants, group grants, guests and pending guest invitations, and the team's owners and admins as a line that cannot be changed; the dialog shows for each person the level they really have and where it comes from ("Can edit, from Everyone"). For a diagram in a team, or one with guests, Private then says "Only people with access can open it" in place of SH-02.2's "Only you can open it".
- [ ] TM-04.4 In Manage access an admin of the diagram finds a member or group by name or email among the team's own only, picks a level, and changes or removes it in the list; each is sent at once, and a failed request puts the entry back and shows the reason (Playwright, as SH-02.2).
- [ ] TM-04.5 Giving a person less than a group gives them says "Still can edit, from Everyone." beside the entry, so nobody believes they took something away that they did not (Playwright).
- [ ] TM-04.6 Two admins changing different entries at the same time both keep their change, and a change to a grant leaves the diagram's `revision` and `updated_at` as they are (a Rust test).
- [ ] TM-04.7 The list, the search and the level choices work by keyboard with a name for screen readers on each ("Access for Ana, can edit"), and axe finds no violations.

## TM-05 User groups

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D24](../04-decisions.md#d24-teams-and-access). A group belongs to one team, holds members of that team and can be granted access like a person. A person can be in many groups.

- [ ] TM-05.1 A new team has the group Everyone with the default level edit; it always holds exactly the team's members, and renaming it, deleting it or changing who is in it answers 409 `built_in_group`, while its default level can be changed, also to none (a Rust test that adds and removes members).
- [ ] TM-05.2 Owners and admins create, rename and delete groups and add and remove members at `/api/teams/{team_id}/groups`; a member gets 403 on each (row B5). A name has 1 to 100 characters, and one the team already has, without regard to case, answers 409 `group_name_taken`.
- [ ] TM-05.3 Adding somebody who is not in the team, a guest included, answers 422 `not_in_team` and adds nobody.
- [ ] TM-05.4 A group's default level (none, view, comment, edit or admin) becomes its grant on every diagram created in the team or moved into it from then on; changing the default later changes no existing diagram's access (a Rust test with a diagram before and one after).
- [ ] TM-05.5 Joining or leaving a group changes the person's level on its diagrams at their next request; deleting a group removes its grants, and people keep what other sources give them (a Rust test).
- [ ] TM-05.6 `/settings/teams/<team id>/groups` shows each group with its members and default level; Delete says how many diagrams the group has access to ("12 diagrams are shared with this group.") and asks first (Playwright).

## TM-06 Guests

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D24](../04-decisions.md#d24-teams-and-access). A guest has access to one diagram without being in its team. Everybody invited to a personal diagram is a guest. Invitations work as TM-01.2 to TM-01.6, for a diagram in place of a team. There are no seats, so nothing counts them.

- [ ] TM-06.1 `POST /api/diagrams/{diagram_id}/invitations` with `email` and `level` (`view` or `comment`) answers 201 with a link as TM-01.2 does, on a personal diagram and on a team's; `edit` or `admin` answers 422 `guest_level` ("Guests can view or comment. To edit together, use a team.") and makes no invitation; a level below admin gets 403 (row A4).
- [ ] TM-06.2 A Rust test runs TM-01.2 to TM-01.6 against a diagram's invitation too: the same hash, expiry, email check, sign-up rule and single 404. Accepting opens the diagram.
- [ ] TM-06.3 A guest gets 404 on the team, its members, groups, folders and every other diagram, and no answer about the shared diagram holds the team's name, its other people's emails or the list of who has access (a Rust test reads each body a guest can get).
- [ ] TM-06.4 The dashboard shows a guest's diagrams under Shared with me, with their level; they can star, export and copy one, and Leave in the card's menu ends their own access (`DELETE /api/diagrams/{diagram_id}/access/me`, 204, then 404); anybody who can open the diagram and is no guest gets 403 on it and keeps their level.
- [ ] TM-06.5 A diagram's admin changes a guest between view and comment and removes them in Manage access, and revokes a pending invitation; each holds from the next request, and `PUT` with `edit` for a guest answers 422 `guest_level`.
- [ ] TM-06.6 An invited person who is in the diagram's team by the time they accept gets a direct grant at that level and is no guest, so TM-03.2 decides; a guest who later joins the team keeps the grant the same way, and loses it on leaving the team (TM-01.7).

## TM-07 Who manages access

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D24](../04-decisions.md#d24-teams-and-access) (rows A4 and A5). The people with the level admin on a diagram manage its access: the owner of a personal diagram, the team's owners and admins, and members given admin on it. The table of refusals is TM-03.1; these are the cases where a person could raise themselves.

- [ ] TM-07.1 With edit, a person gets 403 `forbidden` when they grant, change or remove any access, their own included, invite a guest, change the visibility or make a new link, and `GET` on the access list answers 403 (a Rust test that then finds every grant as it was).
- [ ] TM-07.2 A member with a direct admin grant can do all of row A4 on that diagram, and gets 403 on every B5 and B6 request and A3 and A4 requests on a diagram where they only view.
- [ ] TM-07.3 Nobody can lock a team out of its own diagram: removing every grant leaves the team's owners and admins with admin, and a grant or removal aimed at them changes nothing about it; a diagram admin who removes their own grant is asked first and loses the level at the next request.
- [ ] TM-07.4 A person whose admin level ends while Manage access is open gets 403 on their next change, and the dialog closes with "You can no longer manage access to this diagram." and the entry unchanged (Playwright).

## TM-08 Single sign-on

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D25](../04-decisions.md#d25-email-single-sign-on-and-the-audit-log). OpenID Connect with one provider per instance, off on a new instance. Refusals are Rust tests against a fake provider inside the test, which can sign anything wrongly; the way through is Playwright against a real provider in a container in CI. SAML is not in this milestone (D25). The design preview gets the sign-in button and the settings first for the owner's look.

- [ ] TM-08.1 An instance admin sets the issuer, client id, client secret and the button's name on `/settings/instance`, or the environment does as in SV-11.3; saving reads the provider's discovery document and answers 422 `issuer_unreachable`, or `issuer_mismatch` when it names another issuer, and saves nothing; an issuer without `https` answers 422 unless it is a loopback address. The secret is kept and answered as SV-11.2 says; everybody else gets 403 `forbidden`.
- [ ] TM-08.2 With a provider set, `/login` shows "Continue with <name>" and signing in there opens the page asked for, with SV-04.1's rule for `next`; without one, `/login` is as before and `/api/auth/oidc/` answers 404 (Playwright with the real provider).
- [ ] TM-08.3 The sign-in uses the authorization code flow with PKCE `S256`, a `state` and a `nonce`, kept for 10 minutes and tied to the browser by an `HttpOnly`, `SameSite=Lax` cookie. A wrong, missing, used or expired `state`, one from another browser, and an ID token with a wrong signature, the algorithm `none`, another issuer or audience, a wrong `nonce` or an expiry in the past each answer 401 `sign_in_failed`, with no session and no user made (a Rust test for each).
- [ ] TM-08.4 An account is found by issuer and subject only. An identity that is not connected, with the email of an existing account, `email_verified` or not, instance admin or not, gets no session, connects nothing and changes nothing in that account: it gets 403 `no_account`, the same body, byte for byte, as an identity that may not join (TM-08.5), saying "This sign-in has no account here. If you have one, sign in with your password and connect <name> in your account settings." (a Rust test).
- [ ] TM-08.5 A sign-in makes an account only with `sso_creates_accounts` on (off by default), or on `/invite` under TM-01.5's rules when the provider's email is the invited one, else 403 `invitation_email_mismatch` and no user. The account has the role `member` and no password, and its email counts as confirmed only when `email_verified` is `true`. With a required claim set, an identity without that value gets `no_account` at every sign-in, also a connected one.
- [ ] TM-08.6 Connect on `/settings/account` asks for the password (wrong ones count as in AC-01.7) and ties the identity to the account of the session that started it; an identity another account has answers 409 `identity_in_use`. Disconnect does the same backwards and answers 409 `last_sign_in_method` for an account without a password.
- [ ] TM-08.7 A suspended account gets 403 `account_suspended` after a good sign-in at the provider, and no session. A session from the provider ends 24 hours after its sign-in however much it is used (`sso_session_hours`, 1 to 720), and its next request answers 401 (a Rust test with a fake clock); a person the provider no longer lets in gets no new one.
- [ ] TM-08.8 With `password_sign_in` off, `POST /api/auth/sign-in` answers SV-04.3's 401 for everybody but instance admins, `/login` shows the password form only behind "Sign in as admin", and sign-up and password reset make or change nothing for the others; turning it off needs a provider, else 422, and its dialog says how many people have not connected yet. Sessions stay.
- [ ] TM-08.9 Actions that ask for the password (AC-02.2) ask an account without one to sign in at the provider again instead, and take only a sign-in of the same identity from the last 5 minutes, else 403 `sign_in_again`. Sign out ends the session here and `/login` then offers "Sign out of <name> too" when the provider has an `end_session_endpoint`.

Later: SAML (after 1.0.0, TM-08), sign-out sent by the provider (after 1.0.0, TM-08).

## TM-09 Invitations by email

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D25](../04-decisions.md#d25-email-single-sign-on-and-the-audit-log). The invitations of TM-01, TM-06 and SV-10.2, sent as well as copied. The link and who may use it stay as they are.

- [ ] TM-09.1 With email on, inviting to a team, a diagram or the instance also sends the mail, with the same link the answer holds, unless `send_email` is `false`; the answer adds `email_status` (`queued`, `not_sent`), the same whether or not the address has an account (a Rust test for the three).
- [ ] TM-09.2 With email off the invitation works as TM-01.2: 201 with the link, `email_status` is `not_sent`, and the dialogs show Copy link and nothing about email (Playwright without SMTP).
- [ ] TM-09.3 The mail names the inviter, the role or level, the team or diagram, until when it works and the link; a guest's mail does not name the diagram's team (TM-06.3), and no mail says whether the address has an account.
- [ ] TM-09.4 The list of pending invitations shows Sent, Waiting or Not sent, without the mail server's answer. Send again makes a new link, as the old one is not stored, and the old one then answers TM-01.6's 404. A mail that was still waiting when the server stopped shows Not sent after the start, since waiting mails are only in memory (D25).
- [ ] TM-09.5 One person's invitations send at most 20 mails an hour and 3 a day to one address; beyond that the invitation is still made with its link, and `email_status` is `not_sent` (a Rust test with a fake clock).

## TM-10 Teams from the identity provider

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D25](../04-decisions.md#d25-email-single-sign-on-and-the-audit-log). The instance admin names the claim that lists a person's groups (`sso_groups_claim`, empty by default); each team decides which values belong to it. Applied at every sign-in through the provider.

- [ ] TM-10.1 With the claim named, `/settings/teams/<team id>` shows "Members from <name>", where an owner or admin adds a value with the role `member` or `admin`; `owner` answers 422 `invalid_role`, a member gets 403, and an instance admin who is not in the team 404 (row B5). Without a claim named the section is not there.
- [ ] TM-10.2 Signing in with a value of the claim adds the person to each team that lists it, with the highest role of the matching values; a value no team lists does nothing, and the claim makes no account by itself (TM-08.5).
- [ ] TM-10.3 Signing in without the value ends the membership with everything TM-01.7 says; a membership from an invitation is never changed or ended by the provider, also when a value matches it (a Rust test with both kinds).
- [ ] TM-10.4 A member from the provider shows as such, and changing their role between member and admin or removing them by hand answers 409 `managed_by_provider`; an owner can make them an owner, which turns it into a membership by hand, so the team keeps its owner whatever the claim says (TM-02.4). Leaving (row B3) works, and the next sign-in with the value adds the person again.
- [ ] TM-10.5 A missing claim counts as no groups. A claim that is not a text or a list of texts, or that `_claim_names` says was left out for its size, changes no membership and logs a warning, and the sign-in still works (a Rust test).
- [ ] TM-10.6 Removing a value from a team asks first and says that its people leave at their next sign-in; at the latest that is when their session ends (TM-08.7).

## RT-01 Editing together

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#20-real-time-collaboration), decision: [D26](../04-decisions.md#d26-real-time-editing) (How changes meet, Conflicts), messages: [09-core-interface.md](../09-core-interface.md#live-editing-phase-3). Several people with edit or admin change one diagram; the server puts the changes in one order. "At the same moment" means the second person had not received the first one's change. The Playwright tests use two browser contexts with two accounts.

- [ ] RT-01.1 However changes meet, every copy ends equal: a Rust test runs three simulated editors and the server with random batches of every operation in `apply`'s list, random delays and random refusals, 1,000 runs with printed seeds, and after the last message the serialized documents of all four are equal byte for byte.
- [ ] RT-01.2 A table added, a column renamed and a table moved by one person appear on the other's canvas without a reload, from operation to screen within the `live` budget of `performance-budgets.json` on the 500-table diagram in the CI performance job (set from the worst CI measurement plus about 10%, never above 500 ms).
- [ ] RT-01.3 Changes to different fields of one column at the same moment (the name and the type), and two columns added to the same place of one table, both stay in both documents (a Rust test and Playwright with the messages held back).
- [ ] RT-01.4 When two people set the same field at the same moment, the one the server receives last stays, and both see a notice with the other's name and both values ("Omar set the type of users.email to text at the same moment. Yours was varchar(255)."). A change made after having received the other's gives no notice, and neither does layout.
- [ ] RT-01.5 A change to something already deleted is refused with `not_found`, and the person sees what was not applied and who deleted it ("Rename column was not applied: Omar deleted the table users."). A delete that meets a change made at the same moment takes it along and tells both, and undoing the delete brings the object back with that change.
- [ ] RT-01.6 Two changes that break a rule of the core together (a second primary key on a table, a column that uses an enum the other deletes, a relationship to a deleted column) leave the first; the second is refused with the core's error, its canvas goes back, and the person sees the reason. Two tables given the same name both stay and are listed in Issues for both people.
- [ ] RT-01.7 An import, a dialect change and Reset all positions while another person edits reach the other as one change each, and a change the other made at the same moment is applied after it or refused with a notice, never dropped in silence (a Rust test for each of the three).
- [ ] RT-01.8 An incoming change disturbs nobody's work: text being typed into a name field, a table being dragged, the selection, pan and zoom stay as they are, and a panel whose object was deleted closes with "Omar deleted this table." (Playwright for each).
- [ ] RT-01.9 On the 2,000-table diagram, 10 changes a second from another person make no main-thread task over 50 ms (CR-02.2's rule), and the server needs at most 20 ms for a batch that changes one object and at most 10 times the document's JSON size in memory for the open diagram (measured first, in the building task's first part; a larger number needs the owner).

Later: tables that move on the other's screen while they are still being dragged (Phase 5, RT-01).

## RT-02 Who is here, cursors and selections

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#20-real-time-collaboration), decision: [D26](../04-decisions.md#d26-real-time-editing) (Presence). The design preview gets the avatars, the cursors and the selections first for the owner's look.

- [ ] RT-02.1 The top bar shows an avatar with initials for each other person who has the diagram open, up to 5 and then "+n" with the list; somebody with two tabs is there once; an avatar's tooltip has the name, the level when it is view or comment, and Guest for a guest (Playwright with three people).
- [ ] RT-02.2 Another person's pointer shows on the canvas at the same place of the diagram whatever the pan and zoom of the two are, with their name beside it (a test compares diagram coordinates at two zooms); it goes after 30 seconds without moving and when the pointer leaves the canvas.
- [ ] RT-02.3 Tables, groups, notes, relationships and columns another person has selected have an outline in their color with their name; one's own selection looks as it did, and selecting what another has selected is not blocked.
- [ ] RT-02.4 In Code mode another person's cursor and selection show in the text with their name, and stay at their text when lines are added above it (Playwright).
- [ ] RT-02.5 A click on an avatar, or Enter on it, moves the canvas to what that person sees, once.
- [ ] RT-02.6 Names and levels are all that is sent about people: no message holds an email or a team's name, also to a guest (TM-06.3), and presence is in no table, log line or undo step (a Rust test reads every message two people and a guest receive). Somebody with view or comment is shown like everybody else. The shared view and the embeds show nobody, and nobody there is shown.
- [ ] RT-02.7 An editor sends at most 10 presence messages a second and the server at most 20 to each person whatever the number of people, dropping older positions, not batches; with 20 people moving on the 500-table diagram no main-thread task is over 50 ms.
- [ ] RT-02.8 Closing the tab removes the avatar, cursor and selection for the others within 2 seconds, and a lost network within 60 seconds.
- [ ] RT-02.9 Colors come from the design tokens with a contrast of at least 4.5 to 1 for the name in both themes, and a name always stands beside the color; the avatars are reached by keyboard and read as "<name>, viewing" or "<name>, editing"; with reduced motion cursors jump and do not glide; View > Show other cursors turns cursors off in this browser (axe and Playwright).

Later: following a person's view as it moves (Phase 5, RT-02).

## RT-03 Discussions live

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#20-real-time-collaboration), decision: [D27](../04-decisions.md#d27-discussions) (Live), messages: [09-core-interface.md](../09-core-interface.md#discussions-on-the-connection). Discussions are written over REST (DS-01 to DS-06) and told over the connection of RT-04.

- [ ] RT-03.1 A new thread, a reply, a changed or deleted message, a resolved or reopened thread and one attached elsewhere show for everybody who has the diagram open, in the panel and on the badges, within 1 second and without a reload, for somebody with view and for a guest too (Playwright with three people).
- [ ] RT-03.2 An event is sent only after it is stored, and holds what the REST answer holds: a Rust test compares the two for each kind, finds no email and no team name in any, and finds that a request that failed or was refused sent nothing.
- [ ] RT-03.3 After a lost connection the browser has what it missed: `joined` and each event carry the diagram's discussion count, and on a gap the panel and the badges are read again; a test drops three events of each kind and compares the panel with a fresh reload.
- [ ] RT-03.4 An incoming event disturbs no writing: the text and cursor in a reply stay when others answer, resolve or attach the thread elsewhere, the open thread does not scroll away from a reader who is not at its end, and when the thread is deleted meanwhile the field stays with its text and "Omar deleted this discussion." (Playwright for each).
- [ ] RT-03.5 Reading a thread in one tab clears its unread mark in the same person's other tabs within 1 second, and nobody else is told what somebody has read (a Rust test reads what the others receive).
- [ ] RT-03.6 When the level drops to view the message field goes at once and its text can still be copied; at none the panel closes with the connection (RT-04.3), and no event reaches that person after it (a Rust test).
- [ ] RT-03.7 Discussions change nothing of the document: after 100 events the `revision`, `updated_at`, the undo steps, the save status and the kept batches are as before (a Rust test, and Playwright for the editor's part).
- [ ] RT-03.8 Without a WebSocket (RT-07.7), and between two servers on one database (RT-04.9), new messages show after at most 30 seconds while the page is visible (a Rust test with two `AppState`s, Playwright through the proxy that refuses `Upgrade`).

Later: showing that somebody is writing (Phase 5, RT-03).

## RT-04 The live connection

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#20-real-time-collaboration), decision: [D26](../04-decisions.md#d26-real-time-editing) (Connection), levels: [D24](../04-decisions.md#d24-teams-and-access). `GET /api/diagrams/{diagram_id}/live` is a WebSocket; the editor, and the docs opened by a signed-in person, use it.

- [ ] RT-04.1 The handshake answers 401 without a session, 404 `not_found` with the level none as for an unknown id, 403 `cross_origin` when `Origin` is missing or not the instance's (as SV-04.13 finds it), 426 to a request that is no WebSocket, and 101 from view on; the route is in the table of TM-03.1's test.
- [ ] RT-04.2 Somebody with view or comment receives every change, and a batch they send is refused with `forbidden`, stores nothing and reaches nobody (a Rust test that writes to the socket directly). The docs at `/d/<id>/docs` follow the changes the same way.
- [ ] RT-04.3 When a level changes, the open connection has it within 1 second, and the next batch after the change is judged by the new level: below edit the editor turns read-only with TM-03.5's message, back at edit it can edit again without a reload, and at none, or when the diagram is deleted, the connection closes with 4404 and TM-03.5's message or "This diagram was deleted." Changes not sent yet stay on screen with Save as a copy and Export (a Rust test for a grant, a group, a team membership and a team role; Playwright for the messages).
- [ ] RT-04.4 Signing out, sign out everywhere, suspending and a session's end by time (TM-08.7) close its connections with 4401: at once when done in this server, else at the check every 30 seconds (a fake clock). The editor keeps everything on screen and shows "You have been signed out." with Sign in, which opens in a new tab; after signing in as the same account the waiting changes are sent, and as another account the editor offers Reload and Save as a copy instead.
- [ ] RT-04.5 Without a network editing goes on, the save status says "Offline. 3 changes are waiting.", and closing the tab asks first (SV-06.11). Back online the editor connects by itself (after 1 second, doubling to 30, and at once when the browser says it is online), gets what it missed and sends what waited; everything refused then is in one list with each change's name and reason (Playwright offline with changes by both people).
- [ ] RT-04.6 After more than 24 hours away with changes waiting, nothing is sent: the editor says "This diagram changed while you were away." with SV-06.10's Reload and Save as a copy; without waiting changes it loads the diagram again by itself, keeping pan and zoom (a Rust test with a fake clock, Playwright for the choice).
- [ ] RT-04.7 A batch sent again after a lost answer is applied once: with the same `batch_id` the server answers as the first time, and the document and revision stay (a Rust test that drops the connection between storing and answering).
- [ ] RT-04.8 A restart loses no confirmed change: a test kills the server with SIGKILL during a run of batches, and after the start every confirmed batch is in the document, once. On SIGTERM the server closes connections with 1001 within SV-01.9's 10 seconds, and the editors come back and send what was not confirmed. A tab from before an update of the server can still send what waits, and then says "DBTableSketch was updated." with Reload.
- [ ] RT-04.9 Two server processes on one PostgreSQL database never overwrite each other: with both accepting batches for one diagram each revision exists once, the one that comes second runs its batch on the other's document, and people on the other server see a change after at most 30 seconds (a Rust test with two `AppState`s).
- [ ] RT-04.10 A receiver that is too slow (over 1,000 messages or 16 MiB waiting) is closed with 4408 and comes back by RT-04.5 without holding up the others; a batch over `DBTABLESKETCH_MAX_DIAGRAM_BYTES`, or that would make the document larger, is refused with `diagram_too_large`; a presence message over 16 KiB closes the connection with 1009 (Rust tests).

Later: several servers for one instance that pass changes on at once (after 1.0.0, RT-04).

## RT-05 Undo of one's own steps

Phase 3, static and server mode: static mode only for RT-05.7. Plan: [02-feature-inventory.md](../02-feature-inventory.md#20-real-time-collaboration), decision: [D26](../04-decisions.md#d26-real-time-editing) (Undo is one's own).

- [ ] RT-05.1 Undo takes back the last step made in this tab, never another person's or another tab's, whatever came after it, and the others see it as a change; Edit > Undo names one's own step, and is disabled when there is none, however much the others did (Playwright).
- [ ] RT-05.2 Undoing a step with several fields puts back those that still have the value it gave them and leaves those another person changed since; when none is left it changes nothing, says "Nothing to undo: Omar has changed this since." and goes to the step before at the next Undo (Rust tests).
- [ ] RT-05.3 Undoing an added object is refused when another person has changed it or added to it since (a column, a relationship, a group membership), with "Omar has changed this table since. Delete it if you do not want it.", and the object stays (Rust tests for a table, a column and a group).
- [ ] RT-05.4 Undoing a delete brings the object back with its id, its place, its lines' shapes and the relationships whose other end is still there, and says which relationships did not come back; when another person has used its name since, both stay and Issues lists them (Rust tests).
- [ ] RT-05.5 Undoing Restore version, an import or a dialect change is all or nothing: when another person has changed something it would touch, it is refused with who did, and for Restore the notice names the version tagged before it (RT-07.6).
- [ ] RT-05.6 After undoing ten steps and redoing ten with nobody else editing the document is as it was apart from `meta.updated_at`, and with others editing in between nothing they set is changed (a Rust test with random steps and seeds); the history stays through a lost connection and ends with the tab.
- [ ] RT-05.7 In static mode undo and redo do what they did: every history test from before passes unchanged on the new recorder, undoing the delete of all 2,000 tables takes no longer than before by more than 10%, and `core.wasm` stays in its budget.

## RT-06 Code mode with several people

Phase 3, server mode. Plan: [05-code-mode.md](../05-code-mode.md#how-sync-works-design), decision: [D26](../04-decisions.md#d26-real-time-editing) (Code mode). Builds on CM-03 to CM-05; the server has the text and reads it.

- [ ] RT-06.1 Code typed by one person that reads without errors is sent after CM-03.5's pause and appears in the other's code and on their canvas; the other's cursor, selection and scroll place stay at their text (Playwright).
- [ ] RT-06.2 Code with errors stays with the person typing: the other's code and canvas do not change and they can go on editing the schema, while CM-04.7 holds for the person with the errors only. Their save status says "Fix the errors in the code to save it.", closing the tab asks first, and after a reload the code is offered back from the recovery draft of that browser and account (Playwright).
- [ ] RT-06.3 Two people typing in different lines at the same moment, also in one table's block, both keep every character, and both texts end equal byte for byte with comments and blank lines (a Rust test with random edits and seeds, Playwright once).
- [ ] RT-06.4 Code that is right alone but not after another's change (a `Ref` to a table deleted at the same moment, two columns of the same name) is refused with `code_conflict`: the text of the others stays right, and the person keeps what they typed in their editor, with the errors marked and "Your code no longer fits: Omar deleted the table users."
- [ ] RT-06.5 One person draws while another types: a table renamed on the canvas changes its lines in the code of the person typing in another table, also while that code has errors, and what they typed stays and is sent once it reads (Playwright, and a Rust test for each command of CM-04.1).
- [ ] RT-06.6 After every accepted batch, of operations or of code, the server's `dbml_text` reads without errors to the server's schema (RT-01.1's test with code edits among the batches, on a document with comments); a diagram whose `dbml_text` is null keeps it null until somebody types code.
- [ ] RT-06.7 Undoing typed code takes back one's own characters and what they changed in the diagram, and leaves what others typed since; when the text would then have errors it is refused with the reason (Rust tests).
- [ ] RT-06.8 On the 2,000-table text the server reads a typed change in at most 300 ms on CI's runner, off the threads that answer requests: another diagram's batches meanwhile stay within RT-01.9's time (measured first, in the building task's first part).

## RT-07 Saving and versions while live

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#12-diagram-management), decision: [D26](../04-decisions.md#d26-real-time-editing) (One way to save). Takes the place of DM-03.3, DM-03.4 and SV-06.9 while the editor is connected; they stay as they are in static mode and without a connection (RT-07.7).

- [ ] RT-07.1 Every change is sent as it is made and stored before it is confirmed: the save status says "Saving..." until then and "Saved" with the time after, the editor sends no `PUT`, and Save and Ctrl/Cmd+S send what waits and nothing more (Playwright counts the requests).
- [ ] RT-07.2 In Diagram settings autosave is disabled with "Changes are saved as you make them." while connected; a diagram stored with `autosave_seconds: null` keeps the value, and its changes are saved as they are made. Static mode and `/draw` keep the setting (Playwright on both builds).
- [ ] RT-07.3 `GET /api/diagrams/{diagram_id}`, the list's `revision`, `updated_at`, name and table count, and `GET /api/shared/{share_id}` with its `ETag` have every confirmed change, also one confirmed just before, and each confirmed batch raises `revision` by exactly one (a Rust test on SQLite and PostgreSQL).
- [ ] RT-07.4 `PUT` with `base_revision` equal to the current revision works while others are connected, and reaches them as one change; an older one answers SV-06.4's 409 and changes nothing, so a tab without a connection never overwrites live changes (a Rust test).
- [ ] RT-07.5 Tag a version while others edit never answers 409: the editor waits for its own changes to be confirmed and sends no `revision`, and the server tags the document as it is then, names that revision in the answer and holds everything confirmed before (a Rust test); a request with a `revision` behaves as VH-01.3.
- [ ] RT-07.6 Restoring a version while others have the diagram open says who ("Omar is editing this diagram."), and "Tag the current diagram first" is on and cannot be turned off; the tagged version holds every change confirmed before the restore, and the others see "Sara restored the version <name>." (Playwright). Alone, VH-04.1 holds.
- [ ] RT-07.7 When the WebSocket cannot be opened (three tries) but the API answers, the editor saves as SV-06.9 to SV-06.11 and DM-03 say, with the notice "Live editing is not available. Others see your changes after a reload." once, and tries live again at the next load (Playwright through a proxy that refuses `Upgrade`).
- [ ] RT-07.8 With several people connected one of them, the last to change something, sends the thumbnail and the share image, 10 seconds after the last change (a test counts one upload for changes by three people); a diagram from before live editing opens with the same document, versions and revision (a Rust test on a database of the last release).

## DS-01 Threads

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D27](../04-decisions.md#d27-discussions), tables: [06-data-model.md](../06-data-model.md#meta-and-things-outside-the-document). A thread hangs on a table, a group, a sticky note or the whole diagram and holds one message or more. Starting one is DS-02, who may do it DS-06.

- [ ] DS-01.1 `POST /api/diagrams/{diagram_id}/discussions` with `thread_id`, `message_id`, `anchor` (`kind` `table`, `group` or `note` with its `id`, or `diagram`) and `text` answers 201 with the thread; an id that is not in the document as last confirmed, or is of another kind, answers 422 `anchor_not_found` and stores nothing (a Rust test for each kind).
- [ ] DS-01.2 `POST .../discussions/{thread_id}/messages` with `message_id` and `text` answers 201. Sending either request again with the same ids answers as the first time and makes nothing new, so a lost answer never doubles a message; an id that somebody else's message or another thread has answers 409 `id_taken` (a Rust test).
- [ ] DS-01.3 Messages stand in the order the server stored them, the same for everybody, each with its author's name and time; two replies sent at once both stay (a Rust test with 20 at once on SQLite and PostgreSQL).
- [ ] DS-01.4 A renamed table, group or note keeps its threads, whether renamed on the canvas or in code (CM-03.7), and the panel shows the new name; a thread id of another diagram answers 404 `not_found` as an unknown one.
- [ ] DS-01.5 Threads are in nothing made from the document: with 5 threads on a diagram, its `GET`, a tagged version, Make a copy, every export format, the thumbnail and the share image are the same as without them (a Rust test, and Playwright for the exports).
- [ ] DS-01.6 A changed message shows "edited", and its earlier text is in no answer and no table; a failed send leaves the text in the field with the reason and Try again (Playwright with the request failing).
- [ ] DS-01.7 Deleting the diagram deletes its threads, messages and read marks; deleting an account keeps its messages with "Deleted account" for the name and leaves its name, email and id in no discussion table (a Rust test).

Later: threads on a column or a relationship (Phase 5, DS-01). Later: discussions in the docs view (Phase 5, DC-01).

## DS-02 Starting and finding a thread

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D27](../04-decisions.md#d27-discussions). The right panel (NV-04) gains Discussions with the tabs Open and Resolved. The design preview gets the panel, a thread and the menu items first for the owner's look.

- [ ] DS-02.1 Discuss in the right-click menu of a table, a group and a note, Discuss the diagram in the empty canvas's, New discussion in the panel and Ctrl/Cmd+Shift+; open the panel with an empty message field, which names what the thread will hang on: the one selected object, else the whole diagram. With several objects selected, Discuss and the shortcut are disabled with "Select one table, group or note to discuss it." Nothing is stored before Send (Playwright for each way).
- [ ] DS-02.2 Ctrl/Cmd+; and View > Discussions open and close the panel; both shortcuts, and DS-08's, are commands of the registry with their place in the shortcuts sheet and the command palette, and tests cover a US layout and the German one, where `;` is typed with Shift.
- [ ] DS-02.3 The Open tab lists threads by their newest message with the object's name, the first message's beginning as plain text, the number of replies, and the newest one's author and time; a click opens the thread, and Back returns to the list at the same place.
- [ ] DS-02.4 Show on canvas in a thread selects its object and moves the canvas to it, also when it was far outside the view or in a collapsed group.
- [ ] DS-02.5 Copy link gives `<app url>/d/<diagram id>?discussion=<thread id>`, which opens the editor with that thread, also after signing in first; a deleted or unknown one opens the diagram with "This discussion does not exist anymore." (Playwright).
- [ ] DS-02.6 `GET /api/diagrams/{diagram_id}/discussions` answers 50 threads at a time with a cursor, for `status` `open` or `resolved`, and 100 messages of one thread at a time from the newest; with 500 threads the list keeps fewer than 60 rows in the DOM and makes no main-thread task over 50 ms.
- [ ] DS-02.7 The panel works by keyboard: F6 reaches it, Ctrl/Cmd+Enter sends, Esc in an empty field goes back, and in one with text keeps the text; a new message in the open thread is announced; axe finds no violations in the list, a thread and the field, in both themes.

Later: searching in discussions (Phase 5, DS-02).

## DS-03 Badges and unread

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D27](../04-decisions.md#d27-discussions) (Unread). The design preview gets the badges first for the owner's look.

- [ ] DS-03.1 A table, group or note with open threads has a badge with their number; it goes when the last is resolved, deleted or attached elsewhere, and threads on the whole diagram count only on the Discussions tab (Playwright).
- [ ] DS-03.2 A click on a badge, or Enter on it, opens the panel with that object's threads and All discussions to go back; its accessible name says the numbers ("users, 3 open discussions, 1 unread").
- [ ] DS-03.3 The badge changes no size or place of the table, covers no name, key icon, handle or warning badge (CV-23.1), and is not drawn where a table is drawn without its columns' names (a pixel comparison with badges hidden, and a test over each level of detail).
- [ ] DS-03.4 A message by somebody else that the person has not seen makes the thread unread: a dot with a text for screen readers on the thread and on its badge, and the number of unread threads on the Discussions tab. One's own message never does, and neither does resolving, reopening or attaching elsewhere.
- [ ] DS-03.5 A thread is read once it is open in the panel, its newest message is in view and the page is visible: `PUT .../discussions/{thread_id}/read` with the last message seen answers 204 from view on, an older one than stored changes nothing, and the mark holds in the person's other browsers and for nobody else (a Rust test with two people).
- [ ] DS-03.6 The first time a person opens a diagram everything already there is read, except messages that mention them (DS-09); Mark all as read in the panel clears every mark of that diagram for that person (a Rust test).
- [ ] DS-03.7 `GET /api/diagrams/{diagram_id}/discussions/summary` answers the open and unread numbers for each object in one request; with 500 threads on the 2,000-table diagram the editor makes no other discussion request before the panel is opened, and pan and zoom stay in PF-01.4's budgets.

Later: unread discussions on the dashboard's cards (Phase 5, DM-11).

## DS-04 Resolving

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D27](../04-decisions.md#d27-discussions).

- [ ] DS-04.1 Resolve moves the thread to the Resolved tab with who resolved it and when, takes it off its badge's number, and keeps every message; Reopen moves it back (`PUT .../discussions/{thread_id}/status` with `open` or `resolved`, 200; another value 422 `invalid_status`).
- [ ] DS-04.2 A reply to a resolved thread reopens it in the same transaction, and the field says so before sending ("Your reply opens this discussion again."); changing or deleting a message, and marking as read, do not (a Rust test).
- [ ] DS-04.3 Resolving a resolved thread answers 200 and keeps the first person and time; when a reply and a resolve come at the same moment the thread ends as the one stored last left it, and everybody sees the same (a Rust test with both orders).
- [ ] DS-04.4 After Resolve in an open thread the panel stays on it and offers Undo for 10 seconds, which reopens it; Ctrl/Cmd+Z never touches a discussion (Playwright).

## DS-05 Deleted objects and attaching elsewhere

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D27](../04-decisions.md#d27-discussions) (Where a thread hangs).

- [ ] DS-05.1 Deleting a table, group or note keeps its threads, open and resolved, with every message; the panel shows "Deleted table users" with the last name it had, Show on canvas is disabled, and one can still reply and resolve (Playwright, and a Rust test for each kind).
- [ ] DS-05.2 The threads are back on the object, badge and unread marks included, after each way the object returns with its id: Undo and Redo (RT-05.4), a restored version (VH-04) and a save by `PUT`; a restored version without the object shows the chip (a Rust test for each way; nothing about it is stored but the last name).
- [ ] DS-05.3 Attach to another object lets the person select one table, group or note on the canvas or in the Tables list, and Detach puts the thread on the whole diagram; both work for a thread whose object still exists too, Esc cancels, and `PUT .../discussions/{thread_id}/anchor` checks the object as DS-01.1.
- [ ] DS-05.4 Attaching elsewhere keeps the messages, the status and everybody's read marks, and the thread then stays with the new object when the old one comes back (a Rust test).
- [ ] DS-05.5 When the object is deleted by somebody else while a first message is being written, Send answers 422 `anchor_not_found`, the text stays, and the field offers the whole diagram instead ("Omar deleted the table users. Discuss the whole diagram?") (Playwright).

## DS-06 Who may write, resolve and delete

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D24](../04-decisions.md#d24-teams-and-access) (rows A1 to A3), [D27](../04-decisions.md#d27-discussions) (Who may do what). Every discussion route is in the table of TM-03.1's test.

- [ ] DS-06.1 With view a person reads threads and marks them as read, and gets 403 `forbidden` on starting, replying, changing, deleting, resolving, reopening and attaching, with nothing stored; with none every discussion route answers 404 `not_found`, the same body as for an unknown diagram, and 401 without a session (a Rust test over every route).
- [ ] DS-06.2 With comment, a member and a guest alike, a person starts, replies, resolves and reopens anybody's thread, attaches it elsewhere, and changes and deletes their own messages, while every request that changes the document still answers 403 (a Rust test, and Playwright with a guest).
- [ ] DS-06.3 With comment, changing or deleting somebody else's message answers 403; with edit or admin, deleting it answers 204 and changing it 403: nobody changes what another person wrote.
- [ ] DS-06.4 `DELETE .../discussions/{thread_id}` answers 204 with edit or admin, and to the thread's starter with comment while every message in it is theirs, 403 otherwise; a reply by somebody else that comes in at the same moment is never deleted by the starter's request (a Rust test).
- [ ] DS-06.5 Deleting asks first, takes the text out of the database, and cannot be undone. A deleted first message with answers after it shows "Message deleted"; a deleted later one is gone; deleting the last one that is left deletes the thread.
- [ ] DS-06.6 The editor offers only what the level allows: with view the panel has no New discussion, field, Resolve or Discuss, and says "You can read discussions here. Ask for comment access to write." (Playwright for view, comment and edit).
- [ ] DS-06.7 Moving a diagram to another place (DM-06.4) takes its threads along, and the dialog says so ("Its 4 discussions go with it, and the people there can read them."); afterwards a person who lost access gets 404 on them (a Rust test, Playwright for the dialog).

## DS-07 Nothing about discussions in public

Phase 3, server mode; DS-07.6 is for static mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D27](../04-decisions.md#d27-discussions) (What a public visitor can learn). Sharing: SH-01, SH-03, SH-05.

- [ ] DS-07.1 Threads change nothing in any shared answer: a Rust test requests every route under `/api/shared/` and `/s/`, `/embed/` and `/api/embedded-diagrams/`, read from the router's own table, before and after 5 threads, a reply, a resolve and a mention, and finds status, headers (`ETag` and `Content-Length` included, `Date` left out) and body equal byte for byte. A route added later without being in the test fails it.
- [ ] DS-07.2 The same answers come to a signed-out visitor, a signed-in stranger, a guest and the diagram's owner: a Rust test sends each request of DS-07.1 with each of the four sessions and compares the bodies.
- [ ] DS-07.3 For a public diagram the discussion routes under its diagram id answer 401 without a session and 404 `not_found` to a signed-in stranger, with threads and without, in one body; the share id in place of the diagram id answers the same 404 (a Rust test).
- [ ] DS-07.4 The shared view, its docs and versions, and both embeds show no Discussions tab, badge, menu item or command, their shortcuts do nothing, and the page requests no discussion route and no file of the panel, signed out and signed in as the owner (Playwright reads every request).
- [ ] DS-07.5 `GET /api/shared/{share_id}` with `If-None-Match` still answers 304 after a thread is started (SH-03.6), so nobody sees from a changed answer that people are talking (a Rust test).
- [ ] DS-07.6 The static build has no Discussions in the panel, menus, command palette and shortcuts sheet, does not mention them, and holds no file of the panel (Playwright, and the build's file list).

## DS-08 Hiding the badges

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions).

- [ ] DS-08.1 View > Show discussion badges and Ctrl/Cmd+Alt/Option+; hide and show the badges on the canvas; they are shown at first, and the choice is remembered in this browser for every diagram and is nobody else's (Playwright with a reload).
- [ ] DS-08.2 With badges hidden the Discussions panel, its unread number and Discuss work as before, and Show on canvas still selects the object.
- [ ] DS-08.3 Image export, the thumbnail, the share image, presentation mode, a version's preview and the comparison of versions show no badges, whatever the choice is (a pixel comparison for the export, Playwright for the others).

## DS-09 Mentions and mails

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D27](../04-decisions.md#d27-discussions) (Mentions, Mails). Mentions work on a server without email; the mails are two more kinds of AC-06, `discussion_mention` and `discussion_reply`, both on by default; the level is read again before sending (AC-06.4), and AC-06.5 and AC-06.6 hold for them.

- [ ] DS-09.1 Typing `@` offers people by name, chosen with the arrow keys and Enter or by a click; the message then shows the name, after a rename the new one, and "Deleted account" when the account is gone (Playwright).
- [ ] DS-09.2 `GET /api/diagrams/{diagram_id}/discussions/people` answers names and ids, never an email or a level: to a person of the diagram's team or the owner of a personal diagram everybody whose level is not none, to a guest only those who have written in this diagram's discussions; it needs comment (a Rust test with a guest, a member and an owner).
- [ ] DS-09.3 A mention of somebody who is not offered to the writer answers 422 `mention_not_allowed` and stores nothing, with one body for a member the guest was not offered, a person without access and an id that does not exist (a Rust test).
- [ ] DS-09.4 A mention mails the person mentioned; a message mails those who started the thread, wrote in it or were mentioned in it, and on a personal diagram its owner. Nobody gets a mail for their own message, nobody gets two for one message, and a changed message mails only people it newly mentions (a Rust test for each case).
- [ ] DS-09.5 The mail names who wrote, the diagram and the kind and links to the thread (DS-02.5); it holds nothing of the message and no name of a table, group or note (a Rust test reads both parts of the mail).
- [ ] DS-09.6 A mail waits 2 minutes and is not sent when the person has read the message by then, when the message was deleted, or when their level is none; after a `discussion_reply` mail no other goes to that person for that thread until they have read it, while a mention always mails (a Rust test with a fake clock).
- [ ] DS-09.7 `/settings/notifications` shows both kinds (AC-06.5); without email it and the mails are not there, and mentions still show as unread (DS-03.6).

Later: mentioning a user group (Phase 5, DS-09).

## DS-10 What a message can hold

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#21-discussions), decision: [D27](../04-decisions.md#d27-discussions) (Text). The design preview gets the message field and a message with every format first for the owner's look.

- [ ] DS-10.1 A message shows bold, italic, `code`, code blocks, quotes, numbered and bulleted lists, links and line breaks from Markdown; headings, tables, images and HTML show as the characters typed, and changing a message shows exactly what was typed (Vitest for each).
- [ ] DS-10.2 Nothing in a message runs or loads: a fixed list of attack texts (`<script>`, `<img src=x onerror=...>`, `[a](javascript:alert(1))`, the same with mixed case, a tab or an entity in it, `data:` and `vbscript:` links, `![a](https://other.example/a.png)`, an SVG, an unclosed tag) as message, author name and table name leaves no element but the known ones, no attribute that starts with `on`, no dialog, and no request to another origin (Playwright in the panel).
- [ ] DS-10.3 Only `http`, `https` and `mailto` addresses become links; each opens in a new tab with `rel="noopener noreferrer nofollow"` and shows its address in a tooltip, so a text that says another address is seen. A lint rule or test finds no `{@html}` in the discussions code.
- [ ] DS-10.4 A text that is empty after trimming, or over 10,000 characters, answers 422 with the field error and stores nothing; the field shows the count from 9,000 on. Text in any script, right to left and emoji come back as sent, on SQLite and PostgreSQL (a Rust test).
- [ ] DS-10.5 A message of 10,000 characters made to be slow (`[` or `*` or `>` repeated) shows without a main-thread task over 50 ms, and a long word or a wide code block scrolls or wraps inside the panel (Playwright at the panel's smallest width).
- [ ] DS-10.6 The Markdown parser is in no file the editor loads before the panel is opened, and the panel's own files stay within a budget set from the first build plus about 10% (the size check in CI).
