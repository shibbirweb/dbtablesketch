# download-page The website's Download page (#285, WS-07; #283, WS-05.2)

WS-07: the site build makes `/download/` from the shown release's `release-manifest.json` (DR-05.6) and asset list, with Docker first (`docker run ... ghcr.io/shibbirweb/dbtablesketch:<tag>`), then the binaries grouped by OS with the visitor's OS first, each with its size and SHA-256, then the Install with AI prompt. While no release has a manifest, the build makes no `/download/` page and nothing links to it; once one has, the landing page gains a Self-host button and Docker and Binaries tabs in its quick start. A published release rebuilds the site. It covers WS-07.1 to WS-07.9 and WS-05.2 in `docs/plans/acceptance/08-distribution-website.md`.

`docs/plans/07-site.md` (Site map, Download page, Install with AI, Deploys) sets the shape. It builds on `docs/plans/archive/release-build/` (DR-05: `scripts/release/release-assets.ts` with `ReleaseManifest`, `manifestProblems`, `parseSha256Sums`, `releaseAssetProblems`, `release.yml`) and `docs/plans/archive/docker-image/` (the image and its tags). No release exists yet (the owner's first beta, DR-04.2), so every test runs on fixture releases, and the deployed site keeps showing no Download page until the first release.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue download-page part N from docs/plans/tasks/download-page/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/download-page` (the only feature worktree) | 2026-12-17 |
| Branch | `feat/download-page` from `origin/develop` at `39df577f`; each part pulls it first | 2026-12-17 |
| Commits | `<type>:[#285] summary` | 2026-12-17 |
| Pull request | #821 (draft; part 5 marks it ready) | 2026-12-17 |
| CI | every part | 2026-12-17 |
| Issues | #285 (WS-07), #283 (WS-05, for WS-05.2); part sub-issues #816 to #820 (label `part`) | 2026-12-17 |
| Criteria | WS-07.1 to WS-07.9, WS-05.2 (tests name them; the adviser ticks them at the fold) | 2026-12-17 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/download-page`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1, RL-09.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. A part that adds or renames a CI job says so in Handoff. Stop pushing commits that change only this README to dodge a flake; say so in Handoff and let the adviser re-run.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- One shown release (D1): every page and link reads the one file the build step writes, `website/lib/download/shown-release.generated.json` (null or the checked release), never GitHub directly; the step reads GitHub's Releases API, or a fixture file named by `SITE_RELEASES_FIXTURE` in tests.
- Only what works today: the deployed site shows nothing new until a release has a manifest (no Download page, no Self-host button, no prompt). Tests reach the pages through fixture builds (D2).
- Website unit tests: `bun test` in `website/` (`website/lib`, `website/scripts`), titles naming the criterion (`test("WS-07.1 ...")`). Website Playwright: `website/tests/e2e/<feature>.spec.ts`. Never run Playwright locally; CI runs them (`website build` job).
- Dependencies: none new. Reuse `scripts/release/release-assets.ts` (import it from the website's build step rather than copying its checks).
- No user-visible change until part 5, which adds the `CHANGELOG.md` line. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/download-page/`. `docs/wiki/` changes only as D3 says.

## Shared result files

- `website/lib/download/` (the shown release: types, choice, checks, the generated JSON) and `website/scripts/fetch-shown-release.ts` with its fixtures.
- `website/app/(home)/download/` (the page) and `website/components/download/`.
- `website/components/landing/hero-section.tsx`, `quick-start-section.tsx`.
- `website/playwright.config.ts`, `scripts/build-pages-site.ts`, `.github/workflows/release.yml`, `.github/workflows/website.yml`.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-shown-release.md` | opus | #816 | The build step that picks the shown release (newest stable, else newest pre-release with a manifest, never a draft), checks its manifest against its assets and `SHA256SUMS` with DR-05's checks, and writes `shown-release.generated.json` or null; fixtures and unit tests (WS-07.1, WS-07.2) |
| 2 | `part-02-download-page.md` | opus | #817 | `/download/` only when the shown release exists: version, date, notes link, the Docker command with Copy and the address to open, the binaries by OS with file name, size, link and SHA-256, `SHA256SUMS` with the check and start commands; the fixture builds in Playwright (WS-07.3, WS-07.4) |
| 3 | `part-03-os-first-and-prompt.md` | opus | #818 | The visitor's OS group first (macOS `aarch64` before `x86_64` unless an x86 CPU), the manifest's order without JavaScript; the Install with AI prompt from one source on `/download/` and the getting started page (WS-07.5, WS-07.7, WS-05.2) |
| 4 | `part-04-landing-self-host.md` | opus | #819 | The hero's Self-host button and the quick start's Docker and Binaries tabs when the shown release has an image, neither and no link to `/download/` without one, tested on builds with and without a release (WS-07.9) |
| 5 | `part-05-release-rebuild-and-ready.md` | opus | #820 | `release.yml` starts `website.yml` on `develop` after the assets are uploaded (a workflow test), axe on `/download/` and the link check covering it, the CHANGELOG line and the pull request ready (WS-07.6, WS-07.8) |

## Status

- [x] Plan drafted 2026-12-17.
- [x] Part 1 Shown release (WS-07.1, WS-07.2), 2026-12-17
- [x] Part 2 Download page (WS-07.3, WS-07.4), 2026-12-17
- [x] Part 3 OS first and the prompt (WS-07.5, WS-07.7, WS-05.2), 2026-12-17
- [x] Part 4 Landing Self-host (WS-07.9), 2026-12-17
- [ ] Part 5 Release rebuild and ready (WS-07.6, WS-07.8)

## Decisions

- D1 (2026-12-17, adviser): one build step, `website/scripts/fetch-shown-release.ts`, runs before `next build` (like `sync-docs.ts`) and writes `website/lib/download/shown-release.generated.json` (git-ignored): `null`, or the shown release with its manifest, asset links and `SHA256SUMS` link. It reads GitHub's Releases API with `GITHUB_TOKEN` when set; `SITE_RELEASES_FIXTURE=<file>` replaces the API with a fixture (the releases list plus each asset's text for `release-manifest.json` and `SHA256SUMS`). A release whose manifest disagrees with its assets fails the build with every problem listed. With no token and no fixture (a laptop build), a failed request writes `null` with a warning; in CI (`CI=true`) it fails the build. Reason: one checked source for every page, testable without the network, and a deploy never shows a half-checked release.
- D2 (2026-12-17, adviser): the website's Playwright keeps its main build (live releases, the one that is deployed; its tests hold with or without a release) and adds website-only fixture builds, each served on its own port as its own Playwright project: `with-release` (a beta with a manifest and an image) and `without-release` (no release). The page tests run on `with-release`; WS-07.9 runs on both. Reason: the deployed build must read the real releases, while the page needs a release that does not exist yet.
- D3 (2026-12-17, adviser): WS-05.2's prompt lives in one source file in `website/lib/download/` and renders on `/download/` and on the getting started page only when the shown release has an image; `docs/wiki/getting-started.md` gains only the component tag, which renders nothing without a release, and no prose. Its commands are checked against the commands `/download/` shows (the page that documents them; the user docs come at 1.0.0). Reason: the owner tied WS-05.2 to the Docker image (2026-12-12), and the site describes only what works today.
- D4 (2026-12-17, part 2): no page without a release by a step after `next build`: `website/scripts/remove-download-page.ts` (in `website/package.json`'s `build`) removes `out/download/` when `shown-release.generated.json` is `null`, so `/download/` answers the site's 404; the page itself is a plain `app/download/page.tsx` that calls `notFound()` without a release. Reason: the optional catch-all fails the export ("returned an empty array from generateStaticParams(). With output: export, at least one route must be generated", Next 16.4.6).
- D5 (2026-12-17, part 3): the visitor's OS comes from the user agent first; `navigator.userAgentData.platform` decides only when the user agent names no OS. Reason: every browser's user agent names its OS family, and with Playwright's user agent override Chromium's `userAgentData` can still report the test runner's own computer. The e2e tests set `navigator.userAgentData` themselves (none, or one that reports `x86` or `arm`), so CI's Linux never shows through.
- D6 (2026-12-17, part 3): `<InstallWithAi />` in `docs/wiki/getting-started.md` stays a `.md` file: Fumadocs compiles `.md` without JSX and drops the tag as raw HTML, so `website/lib/docs/remark-component-tags.ts` (a remark plugin added in `lib/source.ts` through `applyMdxPreset`, which keeps every default plugin) turns a line holding only a known component's tag (`docsComponentNames`) into that component. Reason: renaming the page to `.mdx` breaks `./getting-started.md` links from other pages, and GitHub shows nothing for the tag.

## Handoff

- Done: part 4. WS-07.9: `app/(home)/page.tsx` calls `loadShownRelease()` once and passes `shownRelease` to `HeroSection` and `QuickStartSection`. Hero: with a release, a Self-host link (`ServerIcon`, bordered secondary style) beside Open the app to `downloadPageUrl` (new in `lib/layout.shared.tsx`, `${basePath}/download/`); without one, unchanged. Quick start: without a release, today's markup (one `data-quick-start-tab="browser"` label, no `tablist`); with one, a new heading ("Start in your browser, or self-host") and the client `components/landing/quick-start-tabs.tsx` (`QuickStartTabs`, `role="tablist"`, `role="tab"` buttons with `aria-selected`, `aria-controls="quick-start-panel-<id>"`, roving `tabIndex`, ArrowLeft, ArrowRight, Home, End) with three panels `browser`, `docker` (`dockerRunCommand(release)`, then "Open `serverAddress`, where setup starts.") and `binaries` (a Download page link). Inactive panels carry the `hidden` class; a `noscript` style shows every panel without JavaScript (an unlayered rule beats Tailwind's utilities layer). Each steps list is `ol[data-quick-start-steps="<panel>"]`, each command line `[data-quick-start-command]`; `components/landing/window-dots.tsx` is shared. `developmentNotice` in `lib/llms/llms-text.ts` is now `developmentNotice(site)`: without a shown release today's text, with one "The newest release is DBTableSketch <version> (<channel>) ... <base>/download/"; `LlmsSite.shownRelease` (`{ version, channel }`) comes from `load-llms-site.ts`.
- Tests: unit, two WS-07.9 cases in `llms-text.test.ts`; 69 website unit tests pass. Playwright: new `tests/e2e/landing-self-host.spec.ts` (added to `fixtureSpecs`): two `@with-release` tests (Self-host opens `/download/` and its Docker command equals the quick start's; tabs, arrow keys, Binaries link; every panel visible without JavaScript) and one `@without-release` (no Self-host, one Browser label, no `a[href*="/download"]` on the landing page, `/changelog/` and every `docsPageOrder` page). `landing-page.spec.ts`: `WS-02.1 the hero opens the app` and `WS-02.1 the quick start opens the app in the browser` read `hasShownRelease(page)` (a Self-host link in the hero) and assert the no-release form only without one; the steps count now reads `[data-quick-start-steps="browser"] > li`. A local fixture build showed the Self-host link, the tab list, the noscript style and the release notice in `llms.txt` with a release, and none of them and no `/download` link in any HTML file without one.
- WS-02.1's wording ("no Self-host button until the Docker image ships in Phase 1b") is left as it is: the button appears only once a release has an image, which is what WS-07.9 tests.
- CI: on `ab63031c` 51 of 54 check runs passed (CodeQL, performance, every e2e shard and `website build` too); `acceptance` is skipped as usual. `rust (macos-latest)` was cancelled three times while waiting for a macOS runner (no step ran; attempts 2 and 3 were re-runs), which fails the `passed` aggregate. This part changes no Rust, so it is the known runner flake: the adviser re-runs it (`gh run rerun 50075981276 --failed`) when runners are free. In `website build` the three WS-07.9 tests passed on `with-release` and `without-release`, and both edited WS-02.1 tests passed on the main build; WS-02.3 (not touched here) passed on its retry, as in part 3.
- Left: part 5 (release rebuild, axe on `/download/`, link check, CHANGELOG line, pull request ready).
- Decisions: none new.
- Files: the ones above, `website/components/landing/hero-section.tsx`, `quick-start-section.tsx`, `website/playwright.config.ts`. No CI job added or renamed.
- Local checks: `bun run check` passes but for `apps/web`'s type check (no WASM modules in this worktree, as in parts 1 to 3); `bun run lint` and the website's `bun run typecheck` pass.
- Open questions: none.
