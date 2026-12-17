# Part 4: the landing page's Self-host button and quick start tabs

## Goal

When the shown release has a Docker image, the hero has a Self-host button next to Open the app that opens `/download/`, and the quick start gains a Docker tab with WS-07.3's command from the same source and a Binaries tab linking `/download/`; without one, neither, and no link to `/download/` anywhere, so WS-02.1 stays true (WS-07.9, tested on D2's builds with and without a release).

## Read first

1. This plan's README (Rules, D2 to D6, Handoff: what part 3 left).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.9 and WS-02.1; `docs/plans/07-site.md`, Landing page (the hero and quick start rows).
3. `website/components/landing/hero-section.tsx`, `quick-start-section.tsx`.
4. `website/lib/download/download-commands.ts` (`dockerRunCommand`, `serverAddress`), `load-shown-release.ts`.
5. `website/tests/e2e/landing-page.spec.ts` (`WS-02.1 the hero opens the app` at line ~164, `WS-02.1 the quick start opens the app in the browser` at ~249), `website/playwright.config.ts` (`fixtureSpecs`, the tags).
6. `website/lib/llms/llms-text.ts` (`developmentNotice`) and its test; `website/lib/docs/docs-page-order.ts` (the docs page list, for the no-link check).

## Known facts

1. Today the hero has one button (Open the app) and the quick start one Browser label (`data-quick-start-tab="browser"`, no `tablist`); both components say Self-host and the Docker tab join with the Docker image (D7 of the landing plan).
2. Two main-build tests assert there is no Self-host and no Docker text (`landing-page.spec.ts`); they run on the main build, which reads the real releases and will show a release after the first beta (D2), so they must hold with or without one.
3. `developmentNotice` in `llms-text.ts` says "There is no release yet", which is false on a build with a release (part 3's Handoff).
4. A shown release always has an image (its manifest's `docker_image`), so "has a Docker image" is "the shown release exists".

## Code

Files: `website/components/landing/hero-section.tsx`, `quick-start-section.tsx` (and a new client component for the tabs if needed), `website/lib/llms/llms-text.ts`, `load-llms-site.ts` and their test, `website/tests/e2e/landing-page.spec.ts`, new `website/tests/e2e/landing-self-host.spec.ts` (add it to `fixtureSpecs`), this README.

1. Hero: with a shown release, a Self-host button next to Open the app (a secondary style beside the primary one, an icon from `lucide-react` such as `ServerIcon`), linking `<base>/download/`; without one, the hero renders exactly as today. Update the comment.
2. Quick start: without a release, exactly as today (one Browser label, no `tablist`, no Docker text). With one, a real tab list (`role="tablist"`, `role="tab"` with `aria-selected` and `aria-controls`, arrow keys between tabs, a client component) with three tabs in the same window frame: `browser` (today's steps), `docker` (the `dockerRunCommand(release)` line and "open `serverAddress`, where setup starts", from `download-commands.ts`, never typed again) and `binaries` (one line and a link to `/download/` for the file for your OS). The section heading and description may name self-hosting only with a release. Server-render every panel's text so the page works without JavaScript (the Browser panel shown, the others reachable).
3. `developmentNotice`: two texts, chosen by the shown release: without one, today's; with one, it names the newest release (`DBTableSketch <version>`, beta or stable) and `/download/`, and drops "There is no release yet". Unit tests for both.
4. Main-build tests (`landing-page.spec.ts`): make the two tests in Known fact 2 hold with or without a release: they read whether the build has a shown release (the generated file, or whether the hero has a Self-host link) and assert the no-release form only when there is none. Keep every other assertion.
5. Playwright `landing-self-host.spec.ts` (untagged tests run on both fixture builds, as part 2 set up; tag where one build only):
   - `WS-07.9 with a release the hero has Self-host and the quick start has Docker and Binaries tabs` (`@with-release`): Self-host opens `/download/`; the Docker tab's command is exactly the one `/download/` shows; the Binaries tab links `/download/`; arrow keys move between tabs.
   - `WS-07.9 without a release there is no Self-host, one Browser panel and no link to /download/ anywhere` (`@without-release`): the hero and quick start as today, and no `a[href*="/download"]` on the landing page, the changelog and every docs page (`docsPageOrder`).
6. If the WS-02.1 wording no longer fits (it says the hero has no Self-host "until the Docker image ships in Phase 1b"), leave the criterion as it is: the condition is met only once a release has an image, which is what this part tests. Say so in Handoff.

## Steps


1. `git pull` on `feat/download-page`; `bun install` if `bun.lock` changed.
2. Follow the Code section; in `website/`: `bun test ./scripts ./lib`, `bun run typecheck`; at the root `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the WS-07.9 tests pass in CI on both fixture builds and the landing page tests still pass and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
