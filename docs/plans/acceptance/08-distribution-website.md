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
- [x] DR-02.4 Rust jobs run on Linux, macOS and Windows (macOS only on `main`, before a stable release, since 2026-12-24); clippy warnings fail the build. (#314)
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
- [x] DR-04.2 Merging that pull request publishes a GitHub pre-release `v0.1.0-beta.1` whose body is the `[Unreleased]` section word for word. (#976)
- [x] DR-04.3 The stable promote and stable publish workflows exist and are tested with a dry run (no stable is published in Phase 1). (#598)
- [x] DR-04.4 Releases are refused while CI is red or a code scanning alert is open. (#598)

## DR-05 Release build

Phase 1b. Plan: [08-releases.md](../08-releases.md#workflows) (`release.yml`) and [What each channel publishes](../08-releases.md#what-each-channel-publishes). The Docker image itself is SV-02; this feature builds, checks and publishes the release around it.

- [x] DR-05.1 `release.yml` builds the server in release mode with the app embedded (`PUBLIC_APP_MODE=server`) for five targets, `x86_64-unknown-linux-musl`, `aarch64-unknown-linux-musl`, `x86_64-apple-darwin`, `aarch64-apple-darwin` and `x86_64-pc-windows-msvc`, each packed as `dbtablesketch-<version>-<target>.tar.gz` (`.zip` for Windows) holding the binary, `LICENSE` and `README.md`; the target list and the file names come from one script whose unit tests cover every target for a beta and a stable version. (#790)
- [x] DR-05.2 Each archive is unpacked and smoke-tested on a runner of its own OS and architecture before anything is published: with an empty data folder the binary starts, `/api/health` answers 200 within 30 seconds, `/` answers the app's HTML and one of its hashed script files answers 200; the Linux binaries also pass a check that they are statically linked. (#790)
- [x] DR-05.3 The version must match the tag: the workflow stops before building when the tag's version differs from the version in the repository files (`scripts/version.ts`), and a smoke test fails when `dbtablesketch --version` prints anything but the tag's version. (#790)
- [x] DR-05.4 A `SHA256SUMS` asset holds one `<sha256>  <file name>` line for every other asset, in the format `sha256sum -c` reads; after the upload a verify job downloads every asset from the release and `sha256sum -c SHA256SUMS` passes. (#790)
- [x] DR-05.5 Every archive and the Docker image carry a GitHub build provenance attestation, and the verify job's `gh attestation verify` passes for one archive and for the image. (#790)
- [x] DR-05.6 A `release-manifest.json` asset, written by DR-05.1's script and checked against its JSON schema, lists the version, the channel (`beta` or `stable`), the release date, the Docker image with its channel tag, and each archive's target, OS, architecture, file name, size and SHA-256; the verify job checks that every file it names is in the release with that size and the hash `SHA256SUMS` gives. Since 2026-12-24 a beta may come without the two macOS archives, which a run by hand for its tag adds; a stable release has all five. (#790)
- [x] DR-05.7 Publish beta calls `release.yml` for its new pre-release and Publish stable for its new release; the run attaches the archives, `SHA256SUMS` and `release-manifest.json` to that release and pushes the image tags of SV-02.2, all built from the tag's commit. (#790)
- [x] DR-05.8 Nothing is published from a failed build: the upload and image push jobs need every build and smoke test job (a workflow test reads `release.yml`), and a run by hand for an existing tag rebuilds and replaces the assets of the same names without creating another release. (#790)
- [x] DR-05.9 Pull requests that change `release.yml` or its scripts run it as a dry run that builds and smoke-tests every target but the two macOS ones (since 2026-12-24; a stable release, and a run by hand, build them) and publishes nothing (no upload, no registry login; a workflow test checks that only the publish jobs log in). (#790)

Later: code signing and macOS notarization, decided with the extra install channels (Homebrew, Scoop, `.deb`, `.rpm`) before 1.0 (`08-releases.md`, What each channel publishes).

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
- [x] WS-02.2 Animations respect reduced motion, and the page loads nothing from other sites and sets no cookies, apart from the analytics beacon the host adds to the live site (Cloudflare Web Analytics, which the owner keeps on, 2026-12-16). (#636, #739)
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
- [x] WS-05.2 The Install with AI prompt exists on the getting started page; a test checks it uses only commands from the docs. It comes with the Docker image in Phase 1b (owner, 2026-12-12: the docs no longer have the GitHub Pages guide its first version followed, #351). (#821)

## WS-06 Changelog page

Phase 1.

- [x] WS-06.1 `/changelog/` renders `CHANGELOG.md`: `[Unreleased]` first, then each release with its date. (#348)

## WS-07 Download page

Phase 1b. Plan: [07-site.md](../07-site.md#site-map) (`/download/`, Download page; Install with AI). Self-host means the Docker image (SV-02), with the release binaries of DR-05 beside it.

- [x] WS-07.1 The site build makes `/download/` from the shown release's `release-manifest.json` (DR-05.6) and that release's asset list, read at build time, with no file name written by hand; the build fails when the manifest names an asset the release does not have or a hash that differs from its `SHA256SUMS` (unit tests with a fixture release cover both). While no release has a manifest, the build makes no `/download/` page. (#821)
- [x] WS-07.2 The shown release is, while no stable release exists, the newest pre-release with a manifest, labeled Beta, with the `beta` image tag; once a stable exists, the newest stable with `latest`. A unit test covers only pre-releases, a stable with a newer beta (the stable is shown) and drafts (never shown). The page shows the version, the release date and a link to its release notes. (#821)
- [x] WS-07.3 The Docker command comes first: `docker run -d -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/shibbirweb/dbtablesketch:<tag>` with the tag from the manifest, then the address to open (`http://localhost:8080`, where setup starts, SV-03); its Copy button puts exactly that command on the clipboard (Playwright reads the clipboard). (#821)
- [x] WS-07.4 Below Docker the page has one entry per archive in the manifest, grouped by OS (macOS, Windows, Linux), each with its file name, size, a download link to the release asset and its SHA-256, then one link to `SHA256SUMS` with the command that checks a download on each OS (`shasum -a 256 -c`, `Get-FileHash`, `sha256sum -c`) and the command that starts the binary. (#821)
- [x] WS-07.5 The visitor's OS comes first: Playwright with a macOS, a Windows and a Linux user agent finds that OS's group first among the binaries (on macOS `aarch64` before `x86_64` unless the browser reports an x86 CPU); with an unknown user agent or without JavaScript the groups keep the manifest's order; the Docker command stays above the binaries in every case. (#821)
- [x] WS-07.6 A published release updates the page: once DR-05.7 has uploaded the assets, `release.yml` starts `website.yml` on `develop` (a workflow test reads the step), so `/download/` shows the new release with no new commit. (#821)
- [x] WS-07.7 The page carries the Install with AI prompt of WS-05.2, read from the same source file as the getting started page; a test checks the two are the same text and that every command in the prompt appears on `/download/`. (#821)
- [x] WS-07.8 axe finds no violations on `/download/`, and the WS-10.1 link check covers it. (#821)
- [x] WS-07.9 Once a release has a Docker image (the release `/download/` shows, WS-07.2), the landing page's hero has a Self-host button next to Open the app that opens `/download/`, and its quick start gains a Docker tab with WS-07.3's command from the same source and a Binaries tab that links `/download/`; a test builds the site with and without such a release and finds both, or neither and no link to `/download/` anywhere (WS-02.1 stays true for 0.1.0). (#821)

Later: the beta's own download page on `/next/download/` (with versioned docs, WS-04). Later: a link to the self-hosting docs page (first stable release, WS-03.4). Later: more install channels, Homebrew, Scoop, `.deb` and `.rpm` (before 1.0, `08-releases.md`).

## WS-10 Website tests

Phase 1.

- [x] WS-10.1 Playwright checks every page loads under the base path and every internal link resolves. (#501)
- [x] WS-10.2 axe finds no violations on the landing page and a docs page. (#501)
- [x] WS-10.3 Lighthouse CI budgets (performance, accessibility, best practices, SEO at least 90) pass for the landing page. (#501)
