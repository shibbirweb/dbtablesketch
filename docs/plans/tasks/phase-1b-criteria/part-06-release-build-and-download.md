# Part 6: DR-05, WS-07 and Self-host

## Goal

`docs/plans/acceptance/08-distribution-website.md` has DR-05 (release build: server binaries, checksums, Docker images) and WS-07 (download page) with numbered, testable Phase 1b criteria, and a new WS-02 criterion (the next free number, WS-02.4) for the landing page's Self-host button and Docker quick start tab once the image ships.

## Read first

- `README.md` (rules, D1 to D34) and the Handoff (part 5's notes for this part).
- `docs/plans/acceptance/08-distribution-website.md`: `## DR-04` (release workflows, the style), `## WS-02` (WS-02.1 to WS-02.3: the hero has Open the app only for 0.1.0), `## WS-05` (WS-05.2: the Install with AI prompt comes with the Docker image).
- `docs/plans/acceptance/07-platform.md`: the criteria lines of `## SV-02` and `## SV-08` (grep `SV-02\.`, `SV-08\.`): the image and its tags, the update check's upgrade command and binary links (SV-08.6), `DBTABLESKETCH_INSTALL_METHOD=docker`.
- `docs/plans/acceptance/README.md` lines 95 to 145 (status rows; add yours and update the counts line).
- `docs/plans/02-feature-inventory.md` lines 650 to 670 (DR-05, WS-07 and neighbors).
- `docs/plans/08-releases.md` lines 100 to 130 (the workflows table: `release.yml`, `docker.yml`; the channels table) and its Roadmap placement section (Phase 1b: release workflows for the server binary and Docker image).
- `docs/plans/07-site.md` lines 35 to 95 (pages: `/download/` "Self-host install: Docker, binaries per OS, detected OS first"; the landing sections; the beta landing page notes on Self-host and the Docker tab) and lines 155 to 175 (Install with AI).

## Known facts

- (2026-12-12, adviser) Owner, 2026-12-12: Self-host means the Docker image with every feature; the landing page shows no Self-host button until the image ships, and never mentions the GitHub Pages copy. When the image ships the hero gets Self-host (to `/download/`) and the quick start gets its Docker tab (and binaries if DR-05 ships them). WS-02.1's wording names "hero with Open the app and Self-host" for the sections in `07-site.md`; read it and decide whether WS-02.4 is enough or WS-02.1 also needs a reword (a reworded criterion is unticked; avoid it if WS-02.4 can carry the change).
- (2026-12-12, adviser) The release workflows exist (DR-04.1, DR-04.3, DR-04.4) and "later call `release.yml` (nothing is attached until Phase 1b)". DR-05 makes `release.yml` real: binaries for every target, checksums, Docker images, binary tests on every platform before anything is published, the version must match the tag. Decide the targets (recommended: Linux x86_64 and aarch64 musl, macOS aarch64 and x86_64, Windows x86_64) and record them; say whether binaries are signed (recommended for Phase 1b: SHA-256 checksums and GitHub artifact attestations, no code signing; record it).
- (2026-12-12, adviser) WS-07 is the website's `/download/` page: Docker first, binaries per OS with the user's OS detected first, the checksums, the Install with AI prompt (WS-05.2), and only what works (the page lists only artifacts that exist for the latest release; a test reads the release's asset list or a generated manifest, not hand-written names).
- (2026-12-12, adviser) The beta line: betas publish to the `beta` and `X.Y.Z-beta.N` Docker tags and pre-releases; the download page on `/next/` shows the beta, `/` the stable (`08-releases.md`, channels). Until a stable 1.0.0 exists, decide what `/download/` on `/` shows (recommended: the latest pre-release, labeled beta).

## Code

Files: `docs/plans/acceptance/08-distribution-website.md`, `docs/plans/acceptance/README.md` (status rows for DR-05 and WS-07, WS-02's row count if WS-02.4 is added, counts line), `docs/plans/07-site.md` or `08-releases.md` where a decision here changes them, this plan's README.

1. `## DR-05 Release build`, `Phase 1b.` with plan links (`08-releases.md`): `release.yml` builds the server binary for each target with the app embedded; each binary passes its smoke test on its own platform (starts, answers the health endpoint, serves the app) before anything is published; a `SHA256SUMS` file covers every asset and a test checks it; the version in the binary (`--version`) equals the tag; the beta publish attaches the binaries to the pre-release; the Docker image is published with the channel's tags (point to SV-02 for the image itself); a failed build publishes nothing (no half release); attestations if you take them.
2. `## WS-07 Download page`, `Phase 1b.`: `/download/` shows the Docker command first (copyable), then binaries per OS with the visitor's OS first, each with its checksum; the list comes from the release (a manifest or the release API at build time) and a test fails when it names an asset the release does not have; the page links the self-hosting docs only if they exist (docs at 1.0.0, so likely a `Later:` line or a note); beta labeling per your decision; the Install with AI prompt per WS-05.2 (point to it).
3. WS-02.4 (new number): when the Docker image is published, the hero has a Self-host button to `/download/`, and the quick start has a Docker tab with the same command as `/download/`; a test checks both; before the image exists neither shows (the existing WS-02.1 test stays true).
4. Add the status rows and update the counts line. Checks: `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts`, `bun scripts/ci/links.ts`.

## Steps

1. `git pull` on `docs/phase-1b-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#650] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `08-distribution-website.md` has DR-05, WS-07 and the new WS-02 criterion unticked and numbered, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs.

- Tick this part in README Status and rewrite README Handoff (criteria added, by ID).
