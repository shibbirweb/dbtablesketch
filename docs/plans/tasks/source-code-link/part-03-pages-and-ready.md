# Part 3: the links on the pages, and the pull request ready

## Goal

Help > About shows the exact source link in the static build and in server mode; in server mode the dashboard, `/login` and `/setup` show it in a footer, all from `source_url`, so a visitor who has not signed in sees it; Playwright on both builds checks each link's `href`, with `DBTABLESKETCH_SOURCE_URL` set in one server test; the CHANGELOG line; the pull request description and `gh pr ready` (SV-09.2, SV-09.3 page half).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-09.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Help > About (`features/canvas-ui/about-dialog.svelte`, PG-10.3, `tests/e2e/help-about.spec.ts`) and the dashboard header (`routes/+page.svelte`) already link `sourceCodeUrl`.
2. The CHANGELOG says only what works: the source link points at the exact version running, and a self-hosted server can point it at its own modified source.
3. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/source-code-link`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-09.2 and SV-09.3 Playwright tests pass in CI on both builds, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
