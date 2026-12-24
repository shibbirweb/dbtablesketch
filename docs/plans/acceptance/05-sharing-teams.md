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

Later: live updates while the owner edits, before a save (Phase 3, RT-01).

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

- [ ] SH-05.1 For a private diagram, Share > Embed (SH-03.1) offers "Private embed, for people with access" with the snippet of SH-03.1 pointing at `<app url>/embed/d/<diagram id>`; a public diagram's snippet stays `/embed/<share id>`, and DC-06.4's rule for docs embeds stays.
- [ ] SH-05.2 `GET /embed/d/<diagram id>` without a token answers the same page, byte for byte, for a private diagram, a public one and an id that does not exist, with SH-03.3's embed headers and SH-01.7's `noindex`; it shows "Sign in to see this diagram." with Sign in, and no diagram name (a Rust test compares the bodies).
- [ ] SH-05.3 Sign in opens a window at `/connect-embed`, which signs the person in when they are not (SV-04.1), sends the token to the frame and closes, and the frame then shows the read-only canvas with SH-03.2's bar: Playwright frames the page on another origin, with third-party cookies blocked, signed in and signed out. `/connect-embed` itself cannot be framed: it answers SH-03.3's headers for every other page (a Rust test).
- [ ] SH-05.4 `POST /api/diagrams/{diagram_id}/embed-tokens` needs a session and row A1: 201 with a token of 32 random bytes, of which the table holds only the SHA-256 hash, 404 `not_found` with the level none and 401 without a session; the connecting window posts the token only to its own origin, so a page on another origin that opens `/connect-embed` itself receives no message (Playwright).
- [ ] SH-05.5 The token, sent as `Authorization: Bearer`, opens only `GET /api/embedded-diagrams/{diagram_id}` of its own diagram, which answers what SH-01.2 answers; another diagram's id answers 404, and every other `/api/` route that needs a user answers 401 to it (a Rust test over the route table of TM-03.1).
- [ ] SH-05.6 A token answers 401 after 8 hours, and at the next request once its session has ended (sign-out, sign-out everywhere, SV-10's suspend); once the person's level is none it answers 404. The frame checks as SH-03.6 does and then goes back to "Sign in to see this diagram." or shows "You do not have access to this diagram." (a Rust test with a fake clock, Playwright for the message).

Later: private embeds that update before a save (RT-01 decides it in Phase 3).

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
- [ ] TM-03.6 A dashboard card shows the level when it is view or comment, and its menu leaves out what the level does not allow (Edit below edit, Delete below admin); a card open in the browser whose access has ended says so when used and goes with the next reload.
- [ ] TM-03.7 The instance admin gets 404 on a diagram and a team they have no part in, on every route (TM-03.1's test with that person), and making a diagram public gives nobody a level: a signed-in stranger still gets 404 under its diagram id.
- [ ] TM-03.8 Migrating a database from before teams makes every diagram personal to its owner with no grants: a Rust test on a database of the last release finds the same list and the same refusals for two users before and after, on SQLite and PostgreSQL.

## TM-04 Grants to members and user groups

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D24](../04-decisions.md#d24-teams-and-access). Manage access (SH-02) gains People and groups above General access. A grant here is for a diagram in a team, to its members and groups; other people are guests (TM-06). The design preview gets the dialog first for the owner's look.

- [ ] TM-04.1 `PUT /api/diagrams/{diagram_id}/access/users/{user_id}` and `.../access/groups/{group_id}` with `level` (`view`, `comment`, `edit` or `admin`) answer 200, and sending the same again changes nothing; `DELETE` on either answers 204, also when there is none; each holds from that person's next request (a Rust test).
- [ ] TM-04.2 Another `level` answers 422 `invalid_level`; a user who is neither in the diagram's team nor already its guest (TM-06.5), a user id that does not exist and a group of another team answer 422 `not_in_team`, with one body for the first two, and store nothing; a personal diagram has no team, so only its guests can be named there.
- [ ] TM-04.3 `GET /api/diagrams/{diagram_id}/access` lists the direct grants, group grants, guests and pending guest invitations, and the team's owners and admins as a line that cannot be changed; the dialog shows for each person the level they really have and where it comes from ("Can edit, from Everyone").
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
- [ ] TM-06.4 The dashboard shows a guest's diagrams under Shared with me, with their level; they can star, export and copy one, and Leave in the card's menu ends their own access (`DELETE /api/diagrams/{diagram_id}/access/me`, 204, then 404).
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
- [ ] TM-09.4 The list of pending invitations shows Sent, Waiting or Not sent, without the mail server's answer. Send again makes a new link, as the old one is not stored, and the old one then answers TM-01.6's 404.
- [ ] TM-09.5 One person's invitations send at most 20 mails an hour and 3 a day to one address; beyond that the invitation is still made with its link, and `email_status` is `not_sent` (a Rust test with a fake clock).

## TM-10 Teams from the identity provider

Phase 3, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#19-teams-roles-and-permissions), decision: [D25](../04-decisions.md#d25-email-single-sign-on-and-the-audit-log). The instance admin names the claim that lists a person's groups (`sso_groups_claim`, empty by default); each team decides which values belong to it. Applied at every sign-in through the provider.

- [ ] TM-10.1 With the claim named, `/settings/teams/<team id>` shows "Members from <name>", where an owner or admin adds a value with the role `member` or `admin`; `owner` answers 422 `invalid_role`, a member gets 403, and an instance admin who is not in the team 404 (row B5). Without a claim named the section is not there.
- [ ] TM-10.2 Signing in with a value of the claim adds the person to each team that lists it, with the highest role of the matching values; a value no team lists does nothing, and the claim makes no account by itself (TM-08.5).
- [ ] TM-10.3 Signing in without the value ends the membership with everything TM-01.7 says; a membership from an invitation is never changed or ended by the provider, also when a value matches it (a Rust test with both kinds).
- [ ] TM-10.4 A member from the provider shows as such, and changing their role between member and admin or removing them by hand answers 409 `managed_by_provider`; an owner can make them an owner, which turns it into a membership by hand, so the team keeps its owner whatever the claim says (TM-02.4).
- [ ] TM-10.5 A missing claim counts as no groups. A claim that is not a text or a list of texts, or that `_claim_names` says was left out for its size, changes no membership and logs a warning, and the sign-in still works (a Rust test).
- [ ] TM-10.6 Removing a value from a team asks first and says that its people leave at their next sign-in; at the latest that is when their session ends (TM-08.7).
