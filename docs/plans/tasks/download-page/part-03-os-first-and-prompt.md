# Part 3: the visitor's OS first and the Install with AI prompt

## Goal

The visitor's OS group comes first among the binaries (macOS `aarch64` before `x86_64` unless the browser reports an x86 CPU), the manifest's order with an unknown user agent or without JavaScript, Docker always above (WS-07.5). The Install with AI prompt from one source file shows on `/download/` and the getting started page only with a release (D3), and a test checks the two are the same text and every command in it appears on `/download/` (WS-07.7, WS-05.2).

## Read first

1. This plan's README (Rules, D2, D3, D4, Handoff: what part 2 left).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.5, WS-07.7, WS-05.2; `docs/plans/07-site.md`, Install with AI.
3. `website/lib/download/download-commands.ts`, `website/components/download/binaries-section.tsx`, `copy-command-button.tsx`, `website/app/download/page.tsx`.
4. `website/tests/e2e/download-page.spec.ts` and `website/playwright.config.ts` (`fixtureSpecs`, the `@with-release` and `@without-release` tags).
5. `website/components/mdx.tsx`, `website/scripts/sync-docs.ts`, `website/lib/llms/llms-text.ts` and `load-llms-site.ts`, `docs/wiki/getting-started.md` (its front matter and first section only).

## Known facts

1. `osGroups(archives)` keeps the manifest's order, and the page renders it at build time; ordering by the visitor's OS can only happen in the browser, after load, so without JavaScript the build's order stays (WS-07.5).
2. A browser's operating system: `navigator.userAgentData?.platform` (Chromium) or the user agent (`Mac OS X`/`Macintosh`, `Windows`, `Linux` but not `Android`). macOS browsers report `Intel` in the user agent even on Apple silicon, so the CPU comes only from `navigator.userAgentData.getHighEntropyValues(["architecture"])` (`"x86"` or `"arm"`, Chromium only): `aarch64` first on macOS unless that answers `"x86"`.
3. The docs pages are the `docs/wiki/` Markdown copied into `website/content/docs/` and rendered as MDX with `getMDXComponents()`; `/llms-full.txt` reads the same files raw (`load-llms-site.ts`), so a component tag would show there as text unless handled.
4. The server answers `GET /api/health` with 200 once it is up (the smoke test and the image's health check use it).
5. D3: the prompt shows only when the shown release exists (a release has an image); `docs/wiki/getting-started.md` gets the tag and no prose.

## Code

Files: `website/lib/download/download-commands.ts` (or a new `visitor-os.ts`) and its test, new `website/components/download/os-first-binaries.tsx` (client), `binaries-section.tsx`, new `website/lib/download/install-with-ai.ts` and its test, new `website/components/download/install-with-ai.tsx`, `website/components/mdx.tsx`, `website/lib/llms/llms-text.ts` or `load-llms-site.ts` and their test, `docs/wiki/getting-started.md`, `website/app/download/page.tsx`, `website/tests/e2e/download-page.spec.ts`, new `website/tests/e2e/install-with-ai.spec.ts` (add it to `fixtureSpecs`), this README.

1. Visitor's OS, pure: `visitorOs({ userAgent, platform? })` gives `"macos" | "windows" | "linux" | null` (null for Android, iOS, unknown); `orderForVisitor(groups, os, architecture)` moves that OS's group first and, for macOS, `aarch64` before `x86_64` unless `architecture === "x86"`; unknown OS keeps the order. Unit tests `test("WS-07.5 ...")` for each case, Android and an unknown agent included.
2. `os-first-binaries.tsx` ("use client"): renders the groups exactly as the build ordered them on the first render (so the static HTML and the no-JavaScript page keep the manifest's order), then in `useEffect` reads the OS and, where available, the architecture, and reorders. The Docker section stays above in every case (it is outside this component). Keep the markup and test ids of part 2.
3. The prompt, one source (`install-with-ai.ts`): `installWithAiPrompt(release: ShownRelease): string`, built from `download-commands.ts` so every command is one the page shows: check the computer (OS, CPU, whether Docker runs), offer Docker or a binary and recommend Docker when it runs, use only these commands (the Docker command; for each OS the download URL of its archive, the checksum check, the extract and start commands), show each command and wait for approval, start the server, check `http://localhost:8080/api/health` answers, report `http://localhost:8080`, change nothing else. Plain text, no AI product named.
4. `install-with-ai.tsx` (server component): renders nothing when there is no shown release; else a heading `Install with AI`, one line on what it does, the prompt in a code block with a Copy button (`aria-label="Copy the Install with AI prompt"`, reuse `copy-command-button.tsx`, generalised if needed). `/download/` renders it after the binaries. Register it as `InstallWithAi` in `getMDXComponents()`, and add `<InstallWithAi />` on its own line at the end of `docs/wiki/getting-started.md` (D3: the tag only).
5. `/llms-full.txt`: the tag becomes the prompt's text under an `## Install with AI` heading when a release exists and disappears when none; a unit test on both cases.
6. Tests:
   - Playwright `download-page.spec.ts`, `@with-release`: `WS-07.5 the visitor's OS group comes first` with a macOS, a Windows and a Linux user agent (`browser.newContext({ userAgent })`), macOS `aarch64` first, and `x86_64` first when `navigator.userAgentData.getHighEntropyValues` answers `x86` (override it with `context.addInitScript`); an unknown agent and `javaScriptEnabled: false` keep the manifest's order; the Docker block stays above the binaries in every case.
   - Playwright `install-with-ai.spec.ts`: `WS-07.7 WS-05.2 the prompt on /download/ and the getting started page is the same text, and every command in it appears on /download/` (`@with-release`: read both code blocks' text; collect the page's command texts from part 2's command blocks and check each command line of the prompt is among them); `WS-05.2 without a release neither page shows the prompt` (`@without-release`: the getting started page has no `Install with AI` heading).
   - Unit: `install-with-ai.test.ts` (every command in the prompt comes from `download-commands.ts` for the fixture release; no em-dash).

## Steps
## Steps

1. `git pull` on `feat/download-page`; `bun install` if `bun.lock` changed.
2. Follow the Code section; in `website/`: `bun test ./scripts ./lib`, `bun run typecheck`; at the root `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the WS-07.5, WS-07.7 and WS-05.2 tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
