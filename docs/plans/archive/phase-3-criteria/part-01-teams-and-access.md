# Part 1: Teams and access

## Goal

It is written down who may see, comment on, change and manage what, and how a test proves each refusal.

## Read first

1. This plan's README.
2. TM, DM-02, DM-06 and SH-05 in `docs/plans/02-feature-inventory.md` (`grep -n`).
3. SV-04, SV-06 and AC in `docs/plans/acceptance/07-platform.md`, SH-01 and SH-02 in `05-sharing-teams.md`.
4. D6 and D21 in `docs/plans/04-decisions.md`.
5. The files the Code section names.

## Known facts

- Today a diagram has one owner and is private or public; another user's diagram answers 404 on every method (SV-06.6), and an instance has admins and members (AC).
- Rights come from several places at once: the team's role, a user group, a direct grant, a public link. One rule has to say which wins.

## Code

Files: `docs/plans/acceptance/05-sharing-teams.md`, `02-diagrams-and-storage.md`, `acceptance/README.md`, `docs/plans/04-decisions.md`, `06-data-model.md` (the server's tables), `11-ui-architecture.md` (routes and screens).

1. **The rights matrix**: every action of the API and the editor against none, view, comment, edit and admin, the team roles and guests, as one table in the decisions; criteria name rows of it.
2. **Teams, members, invitations, user groups, guests** (TM-01 to TM-07), and what happens to diagrams when a member leaves or a team is deleted.
3. **Folders and several teams** (DM-02, DM-06), and moving a diagram between a person and a team.
4. **SH-05** and Manage access with people and groups.

## Steps

1. `git pull` on `docs/phase-3-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-01 to TM-07, DM-02, DM-06 and SH-05 have criteria and rows in the status table.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every right in the matrix has a criterion for who is refused.
- Tick this part in README Status and rewrite README Handoff.
