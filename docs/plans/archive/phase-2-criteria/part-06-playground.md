# Part 6: playground

## Goal

`docs/plans/acceptance/02-diagrams-and-storage.md` has numbered, testable Phase 2 criteria for PG-01 to PG-07, with `Later:` lines and status rows.

## Read first

- `README.md` (rules, D1 to D5, and the Decisions earlier parts added) and the Handoff.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the status table rows of the file you write in.
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/acceptance/02-diagrams-and-storage.md`: the headings and criteria lines of the existing `## PG-` sections (grep `^## PG-`): PG-08 onwards are Phase 1 static mode features; check that the new ones do not repeat them.
- `docs/plans/02-feature-inventory.md` lines 297 to 315 (playground).
- `docs/plans/03-feature-scope.md` lines 13 to 37: "Playground (13): static mode is the playground; server mode also at `/draw` without login".
- `docs/plans/acceptance/07-platform.md`: the criteria lines of `## SV-05` (instance settings: PG-02's cap and PG-05's expiry are admin settings, off by default, AGENTS.md).
- Part 5's Decisions in README (share ids, SH-01).

## Known facts

- (2026-12-19, adviser) Static mode already is the playground (PG-08 onwards, Phase 1). Phase 2's PG-01 to PG-07 are mostly server mode's `/draw`: the full editor signed out, saving to the browser after every change, as static mode does. Check which parts of PG-04 (`#ddl=`, `#dbml=`, `#patch=`, `#gh=`, `?driver=`) and PG-06 static mode already proves (grep `#ddl` in the acceptance files); write only what is left, in both modes where it applies.
- (2026-12-19, adviser) PG-02 table cap and PG-05 expiry: optional instance settings, off by default; a test turns each on and checks the message or the 410 for an expired link. PG-05's 30 days and the year need a clock the test controls (say so).
- (2026-12-19, adviser) PG-03 "Save this diagram" signs up or signs in and moves the browser diagram to the account as a server diagram (SV-06); "pick a team" is `Later:` (Phase 3, TM).
- (2026-12-19, adviser) PG-07: signed out, Share gives a snapshot link (a frozen copy stored on the server in server mode, a URL-encoded link in static mode, decide the size limit); signed in, the live link is SH-01 (point to it).

## Code

Files: `docs/plans/acceptance/02-diagrams-and-storage.md`, `acceptance/README.md`, `11-ui-architecture.md` (`/draw`), `07-platform.md` only if a new instance setting needs an SV-05 criterion (then a new SV-05 number is not allowed, SV-05 is Phase 1b: put the setting in the PG criterion and record it), this plan's README.

1. PG-01 to PG-07 in ID order before the existing PG sections.
2. Each feature about 2 to 6 criteria.
3. Status rows and counts; Decisions; checks from the Rules.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the file has PG-01 to PG-07 with unticked, numbered criteria and their Later lines, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs (and the roadmap files if the part added a feature ID).
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
