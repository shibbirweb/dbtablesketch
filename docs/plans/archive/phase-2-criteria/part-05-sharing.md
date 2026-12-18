# Part 5: sharing

## Goal

A new `docs/plans/acceptance/05-sharing-teams.md` has numbered, testable Phase 2 criteria for SH-01 (visibility), SH-02 (Manage access dialog), SH-03 (embeds) and SH-04 (links for pull requests and READMEs), and `02-diagrams-and-storage.md` has DM-09 (the visibility badge), with `Later:` lines and status rows.

## Read first

- `README.md` (rules, D1 to D5, and the Decisions earlier parts added) and the Handoff.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the status table rows of the file you write in.
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/acceptance/README.md` lines 1 to 40 (the Files table: `05-sharing-teams.md` holds SH, TM, RT, DS, PR) and `02-diagrams-and-storage.md` lines 1 to 10 (a header to copy).
- `docs/plans/02-feature-inventory.md` lines 267 to 296 (DM-09), 297 to 315 (PG-07's snapshot links), 400 to 425 (sharing, teams).
- `docs/plans/acceptance/07-platform.md`: only the criteria lines of `## SV-04` and `## SV-06` (grep `SV-04\.`, `SV-06\.`): sessions, guards and the diagrams API, which public access must extend without weakening (another user's private diagram stays 404).
- `docs/plans/04-decisions.md` D10 (static mode shares by URL-encoded link).

## Known facts

- (2026-12-19, adviser) Phase 2 has no teams (Phase 3), so SH-02 Manage access in Phase 2 is visibility only (private or public with a link) plus copying the link; inviting people and roles are `Later:` (Phase 3, TM). Record it.
- (2026-12-19, adviser) SH-01 public: anyone with the link views read-only, signed out; private: only the owner; the server's API answers a public diagram's document to anyone and keeps 404 for a private one. Decide whether a public link is the diagram's `/d/<id>` or a separate unguessable view id (recommended: a separate share id, so turning public off and on again can rotate it; record it).
- (2026-12-19, adviser) SH-03 embeds: `/embed/<share id>`, public diagrams only, pan, zoom, full screen, auto updates (polling or a reload on save, decide), sent with headers that allow framing only for the embed route (the rest of the app keeps its frame-ancestors rule, SV-01); a test loads it in an iframe on another origin.
- (2026-12-19, adviser) SH-04: the links are retrievable via API and MCP, which are Phase 4; in Phase 2 the Share dialog gives a copyable Markdown snippet (image link plus diagram link) for a README; the API and MCP retrieval is a `Later:` line (Phase 4, AP, MC). Record it.
- (2026-12-19, adviser) Static mode's share: a URL-encoded link (PG-07 in part 6 owns the snapshot link); SH criteria are server mode unless they say otherwise.
- (2026-12-19, adviser) The Share dialog and the badge are new screens: the design preview gets them first (Rules).

## Code

Files: new `docs/plans/acceptance/05-sharing-teams.md`, `02-diagrams-and-storage.md` (DM-09), `acceptance/README.md` (status rows, a section for the new file if the table is split by file, counts), `11-ui-architecture.md` (routes), `04-decisions.md` if a security choice belongs there, this plan's README.

1. The new file's header as the other files have it; SH-01 to SH-04 in ID order.
2. Each feature about 3 to 8 criteria, with the server's status codes, the headers and the signed-out view.
3. DM-09 in the DM block of `02-diagrams-and-storage.md`.
4. Status rows and counts; Decisions; checks from the Rules.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the files have the five features with unticked, numbered criteria and their Later lines, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs (and the roadmap files if the part added a feature ID).
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
