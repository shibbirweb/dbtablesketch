# Part 2: The tools pages

## Goal

`/tools` lists the pages, and SQL to diagram and DBML to diagram make a diagram from text (IM-12).

## Read first

1. This plan's README and part 1's Handoff.
2. IM-12 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The app is one page application: a route is a folder in `apps/web/src/routes/`; GitHub Pages serves deep links through its fallback page (WS-10, `website` tests).
- `page_redirect` in `crates/dbtablesketch-server/src/routes.rs` decides which pages open signed out (SV-04.14).
- The import dialog's Review shows counts and the log (`import-review-step.svelte`).

## Code

Files: `apps/web/src/routes/tools/` (new: the list and the two pages), `features/tools/` (new: `tools-page.svelte`, `text-to-diagram-page.svelte`, `text-to-diagram-state.svelte.ts`), `i18n/tools-messages.ts` (new), `routes/+page.svelte`, `features/dashboard/`, `features/design-preview/`, `crates/dbtablesketch-server/src/routes.rs`.

1. **One page component** for both formats, with a text area, the dialect choice with Auto-detect, and Create diagram (IM-12.1).
2. **Reading while typing** (IM-12.2): after a short pause, in a core session of the page; a newer text drops the older answer, the reading that is not used is discarded. Counts and the log with line numbers, or the problem with line and column; Create diagram is disabled without a reading that brings something.
3. **Create diagram** (IM-12.3) opens the text the way part 1 opens a link's: in static mode saved in browser storage, in server mode a draft until saved. Signed out on a server it says that it needs signing in and goes to `/login`; the text is not lost on the way back (kept in this tab's session storage only for that).
4. **`/tools`** (IM-12.4): a line for each page that exists; the formatter's comes with part 4. A Tools link in the diagram list and the dashboard. A page title and description of its own for each.
5. **The server** lets `/tools` and what is below it through signed out, also while sign-up is off, but not before setup (SV-03.1).
6. **The design preview** shows the same components at an address of its own (D2).
7. **Tests**: Vitest for the state; `tools-text-to-diagram.spec.ts` on the static build and in `tests/server/` (signed in and out); a Rust test of the redirect; the pages in `axe-every-screen.spec.ts` in both themes and at 360 px; loading each address directly, on the Pages build too.

## Steps

1. `git pull` on `feat/links-and-tools`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- IM-12.1 to IM-12.4 have tests on both builds.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No request holds the text.
- Tick this part in README Status and rewrite README Handoff.
