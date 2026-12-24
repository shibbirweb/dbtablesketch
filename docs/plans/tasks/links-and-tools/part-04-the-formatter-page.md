# Part 4: The formatter's page

## Goal

The formatter has its page (TL-01).

## Read first

1. This plan's README and part 3's Handoff.
2. TL-01.1, TL-01.2, TL-01.5 and TL-01.6 in `docs/plans/acceptance/03-import-export.md`.
3. The files the Code section names.

## Known facts

- Part 2's pages and `/tools` are the pattern.
- App settings in this browser are classes such as `saving-preferences.svelte.ts`.

## Code

Files: `apps/web/src/routes/tools/sql-formatter/`, `features/tools/sql-formatter-page.svelte`, `sql-formatter-state.svelte.ts`, `sql-formatter-preferences.svelte.ts` (new), `tools-page.svelte`, `i18n/tools-messages.ts`, the design preview.

1. **The page**: input and output side by side, one above the other on a narrow screen; the dialect and the options; the output follows the input after a short pause, and an older answer is dropped.
2. **Options** remembered in this browser (TL-01.2); a stored value that is not known any more falls back to its default.
3. **Errors** (TL-01.5) with line and column in place of the output; a text over the limit is refused before it is formatted.
4. **Copy**, with Copied said to screen readers too, and **Turn this into a diagram**, which opens SQL to diagram with the text and the dialect (TL-01.6), handed over in the page and not in the address.
5. **Tests**: `tools-sql-formatter.spec.ts` on both builds, signed out on the server, with the hosts the page asks (TL-01.1); axe in both themes, 360 px; the design preview's page.

## Steps

1. `git pull` on `feat/links-and-tools`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TL-01.1 and TL-01.6 have tests on both builds.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No request holds the SQL.
- Tick this part in README Status and rewrite README Handoff.
