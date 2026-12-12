# Acceptance: Distribution and website (DR, WS)

Plan: [08-releases.md](../08-releases.md), [07-site.md](../07-site.md),
[12-phase-0.md](../12-phase-0.md). Rules: [README.md](README.md).

## DR-01 Repository setup

Phase 0.

- [x] DR-01.1 `develop` is the default branch and `main` exists; `LICENSE` (AGPL-3.0), `README.md`, `CHANGELOG.md`, `AGENTS.md` and the community files in `.github/` are present. (#324)
- [x] DR-01.2 The issue forms, discussion forms and `dependabot.yml` pass a schema check in CI, and the pull request template exists. (#314)
- [x] DR-01.3 Rulesets on `develop` and `main` require a pull request, every check and code scanning results, and block force pushes and deletion; `scripts/ci/repo-settings.test.ts` checks them, and the default branch and `main` (DR-01.1), through the GitHub API. (#324)
- [x] DR-01.4 Pull requests into `develop` and `main` can only be merged with a merge commit (squash and rebase merging are off), so branch commits are kept, and the merge commit message is the pull request title. Checked by the same settings test. (#367)

## DR-02 CI with gate jobs

Phase 0.

- [x] DR-02.1 Every job in `ci.yml` reports on every pull request, as a fast no-op when its area did not change. (#314)
- [x] DR-02.2 The `passed` gate job fails when any other job fails. (#314)
- [x] DR-02.3 `scripts/ci/workflow-gates.test.ts` fails for a workflow with a path-filtered trigger, a missing gate, or a job its gate does not wait for. (#314)
- [x] DR-02.4 Rust jobs run on Linux, macOS and Windows; clippy warnings fail the build. (#314)
- [x] DR-02.5 The `pr` job fails when a pull request title or any of its commit messages does not follow the commit format, or when a commit message, the title or the description carries a co-author trailer or AI attribution. (#314)
- [x] DR-02.6 The license check fails when an installed JavaScript package has a license outside the AGPL-compatible allow list and is not listed as an exception with a reason. (#314)

## DR-03 Version script and changelog

Phase 0.

- [x] DR-03.1 `bun scripts/version.ts check` fails when any version copy differs from the workspace version. (#315)
- [x] DR-03.2 `next` follows every row of the bump table in `08-releases.md` and its edge cases (no tag yet; `beta` refused with no `feat:` or `fix:` since the last tag), one unit test each. (#315)
- [x] DR-03.3 `changelog` refuses a beta while `[Unreleased]` is empty and, for a stable, turns it into a dated section with a new empty `[Unreleased]` above. (#315)
- [x] DR-03.4 `notes` prints `[Unreleased]` or a given version's section exactly as written. (#315)

## DR-04 Release workflows

Phase 1 (first beta).

- [x] DR-04.1 Prepare release with `bump: minor` on `develop` opens `chore:[REL-N] release 0.1.0-beta.1` with the `[Unreleased]` section as its description; `dry_run` only prints the version and notes. (#598)
- [ ] DR-04.2 Merging that pull request publishes a GitHub pre-release `v0.1.0-beta.1` whose body is the `[Unreleased]` section word for word.
- [x] DR-04.3 The stable promote and stable publish workflows exist and are tested with a dry run (no stable is published in Phase 1). (#598)
- [x] DR-04.4 Releases are refused while CI is red or a code scanning alert is open. (#598)

## DR-06 Acceptance check

Phase 0.

- [x] DR-06.1 `bun scripts/acceptance.ts` reports, per feature, which criteria have tests, and with `--reports` which of those passed in the CI run (from the test jobs' JUnit reports). (#317)
- [x] DR-06.2 It fails when an `Accepted` feature has a criterion without a passing test, a test names an unknown ID, or the README status line or status table (features, phases, criteria counts) disagrees with the files. (#317)

## DR-07 Roadmap sync

Phase 0.

- [x] DR-07.1 CI builds the roadmap from the plan docs (`bun scripts/roadmap/plan.ts --check`) and fails on a duplicate feature ID or key, an ID without an area, or a feature that is in no phase and not listed under "Not building". (#318)
- [x] DR-07.2 Unit tests cover feature parsing, phase ranges and short titles. (#318)
- [x] DR-07.3 Running `sync.ts` twice in a row against a fake `gh` changes nothing the second time. (#318)
- [x] DR-07.4 Board Status follows the acceptance status table: Not started (or no row) is Todo, In progress is In Progress, Accepted is Done, Dropped is left as it is; a feature's Status changed by hand is put back by the next sync, a task issue keeps its own Status, and a second run changes nothing. (#360)

## WS-01 Website skeleton and Pages deploy

Phase 0.

- [x] WS-01.1 `website.yml` deploys the landing page at `/dbtablesketch/`, docs at `/dbtablesketch/docs/` and the app at `/dbtablesketch/app/`; Playwright checks all three under the base path. (#322)
- [x] WS-01.2 Pull requests build and test the site without deploying. (#321)
- [x] WS-01.3 Reloading a deep app link (`/dbtablesketch/app/d/<id>`, with or without a `#` part) opens the app at that route, not the website's 404 page. (#321)

## WS-02 Landing page

Phase 1.

- [x] WS-02.1 The landing page has the sections in `07-site.md` (hero with Open the app and Self-host, how it works, two ways to design, quick start, works with, features, numbers, open source, footer), each describing only what works in the release it ships with (for 0.1.0, `07-site.md` Landing page for the first beta: the hero has Open the app only, no Self-host button until the Docker image ships in Phase 1b, and the landing page does not mention the GitHub Pages copy (owner, 2026-12-12: Self-host means the Docker image with every feature, on the user's own machine or server); the two ways are drawing and importing; the quick start has one Browser tab). (#636)
- [x] WS-02.2 Animations respect reduced motion, and the page has no tracking. (#636)
- [x] WS-02.3 The numbers section's counts come from the same source as the sections or pages they link to, and a test checks that source against the app's own lists (for 0.1.0: databases, import formats and export formats; keyboard shortcuts join with their generated docs page). (#636)

## WS-03 Docs pages with search

Phase 1.

- [x] WS-03.1 Docs pages are built from `docs/wiki/` by the sync script; the copied folder is not committed. (#344)
- [x] WS-03.2 The sidebar, table of contents and previous / next links follow the folder `meta.json` files. (#344)
- [x] WS-03.3 The docs search (Fumadocs static search) finds docs pages by their text. (#344)
- [ ] WS-03.4 At the first stable release, user docs cover every feature: getting started, the canvas editor, import, export, saving (with linked files kept in a folder synced by a cloud provider's desktop app), keyboard shortcuts, self-hosting with the Docker image (Phase 1b; the GitHub Pages guide was removed from the docs, owner 2026-12-12). Until then the pages live today stay as they are (owner, 2026-12-03).

## WS-05 llms.txt and Install with AI

Phase 1.

- [x] WS-05.1 `/llms.txt` lists what DBTableSketch is and every docs page with its link and description; `/llms-full.txt` holds the full docs text. (#348)
- [ ] WS-05.2 The Install with AI prompt exists on the getting started page; a test checks it uses only commands from the docs. It comes with the Docker image in Phase 1b (owner, 2026-12-12: the docs no longer have the GitHub Pages guide its first version followed, #351).

## WS-06 Changelog page

Phase 1.

- [x] WS-06.1 `/changelog/` renders `CHANGELOG.md`: `[Unreleased]` first, then each release with its date. (#348)

## WS-10 Website tests

Phase 1.

- [x] WS-10.1 Playwright checks every page loads under the base path and every internal link resolves. (#501)
- [x] WS-10.2 axe finds no violations on the landing page and a docs page. (#501)
- [x] WS-10.3 Lighthouse CI budgets (performance, accessibility, best practices, SEO at least 90) pass for the landing page. (#501)
