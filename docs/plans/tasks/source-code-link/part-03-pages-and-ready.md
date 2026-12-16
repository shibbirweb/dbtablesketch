# Part 3: the links on the pages, and the pull request ready

## Goal

Help > About shows the exact source link in the static build and in server mode; in server mode the dashboard, `/login` and `/setup` show it in a footer, all from `source_url`, so a visitor who has not signed in sees it; Playwright on both builds checks each link's `href`, with `DBTABLESKETCH_SOURCE_URL` set in one server test; the CHANGELOG line; the pull request description and `gh pr ready` (SV-09.2, SV-09.3 page half).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-09.
3. `apps/web/src/lib/app-info.ts` and `source-code-link.ts` (part 1), `apps/web/src/lib/server-api/auth-client.ts` (`publicInstance`) and its test, `apps/web/src/lib/features/canvas-ui/about-dialog.svelte`, `apps/web/src/routes/+page.svelte` (the header's source link), `apps/web/src/routes/login/+page.svelte`, `apps/web/src/routes/setup/+page.svelte`, `apps/web/src/routes/sign-up/+page.svelte` (how a signed-out page reads the public answer).
4. `apps/web/tests/e2e/help-about.spec.ts` (PG-10.3, both canvases), `apps/web/tests/server/server-fixture.ts` (`serverSettings`), `apps/web/tests/server/account-steps.ts` (`setUpThroughApi`, `signInPage`), `.github/workflows/ci.yml` (the `server e2e` job's debug server build step).

## Known facts

1. Help > About (`features/canvas-ui/about-dialog.svelte`, PG-10.3, `tests/e2e/help-about.spec.ts`) and the dashboard header (`routes/+page.svelte`) already link `sourceCodeUrl`.
2. The CHANGELOG says only what works: the source link points at the exact version running, and a self-hosted server can point it at its own modified source.
3. Checked 2026-12-17: only `/sign-up` reads `GET /api/instance/public` today (`publicInstance`, `isSignUpOpen` only). The server answers `source_url` on it (part 2) to anyone, signed in or not.
4. CI's `server e2e` debug server is built without `DBTABLESKETCH_COMMIT`, so its `source_url` is the repository root while the app build (git) knows the commit; setting `DBTABLESKETCH_COMMIT: ${{ github.sha }}` on that step makes both the same commit (on a pull request `github.sha` is the merge commit the checkout is on).

## Code

Files: `apps/web/src/lib/server-api/auth-client.ts` and its test, new `apps/web/src/lib/features/shell/source-link.svelte.ts` (or `features/source-code/`), new `apps/web/src/lib/features/shell/source-code-footer.svelte`, `about-dialog.svelte`, `routes/+page.svelte`, `routes/login/+page.svelte`, `routes/setup/+page.svelte`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/e2e/help-about.spec.ts`, new `apps/web/tests/server/source-code-link.spec.ts`, `.github/workflows/ci.yml` (one `env:` line), `CHANGELOG.md`, this README.

1. `auth-client.ts`: `PublicInstance` gains `sourceUrl: string | null` (the answer's `source_url` when it is a string starting with `http://` or `https://`, else `null`); tests for both.
2. `source-link.svelte.ts`: one shared source link for the page: in the static build `sourceCodeUrl` (part 1) and nothing else; in server mode it starts as `sourceCodeUrl` and, once, asks `publicInstance()` (one request per page load, shared by every reader; a failed request keeps the build link) and then holds the server's `sourceUrl`. A small class with a `$state` field and `useSourceLink()` / `provideSourceLink()` through context from `routes/+layout.svelte`, or a module-level instance if context is awkward for the dialog; say which in Handoff.
3. `source-code-footer.svelte`: a footer with a "Source code" link (`rel="external noopener"`, `target="_blank"`) to the shared link, styled like the page's muted text; rendered in server mode on `/` (the dashboard), `/login` and `/setup`. The dashboard header's link and Help > About (`about-dialog.svelte`) read the same shared link, so every source link in server mode follows `DBTABLESKETCH_SOURCE_URL` (SV-09.3).
4. `ci.yml`: `DBTABLESKETCH_COMMIT: ${{ github.sha }}` on the `server e2e` job's server build step (Known fact 4).
5. Tests:
   - `help-about.spec.ts` (static build, both canvases): rename or add `SV-09.2 Help > About links the build's exact source (<side>)` with the `tree/<40 hex>` check part 1 put in PG-10.3 (keep PG-10.3's other checks).
   - `tests/server/source-code-link.spec.ts`: `SV-09.2 the login and setup pages show the source link in their footer` (a fresh server: `/setup` before setup, `/login` after, each footer link's `href` equals `GET /api/instance/public`'s `source_url`, signed out); `SV-09.2 the dashboard footer and Help > About link the source in server mode` (signed in; open a diagram for About); `SV-09.3 DBTABLESKETCH_SOURCE_URL points every source link at the setting` (`test.use({ serverSettings: { DBTABLESKETCH_SOURCE_URL: "https://git.example.com/fork" } })`: `/setup`, `/login`, the dashboard footer and header, and About all link it, and the public answer gives it).
6. `CHANGELOG.md` under `## [Unreleased]`: Known fact 2.
7. Pull request #795: `gh pr edit 795 --body-file <file in ~/prefetch/dbtablesketch/source-code-link/>` (what it does, D1 and D2 in short, a plain bullet test plan, no "Closes #271"), then `gh pr ready 795` once every check on the head commit passes.

## Steps

1. `git pull` on `feat/source-code-link`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-09.2 and SV-09.3 Playwright tests pass in CI on both builds, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
