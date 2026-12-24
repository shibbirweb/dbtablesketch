# Part 4: The formatter's page

## Goal

The formatter has its page (TL-01).

## Read first

1. This plan's README and part 3's Handoff.
2. TL-01.1, TL-01.2, TL-01.5 and TL-01.6 in `docs/plans/acceptance/03-import-export.md`.
3. The files the Code section names.

## Known facts

- The request, its defaults and its errors are in the README's Handoff (D11) and `SqlFormatOptions` of `@dbtablesketch/core-protocol`.
- `TextToDiagramState` reads while typing: a pause of 300 ms, one core session of its own, the newest text only, a new session after a crash. The formatter needs the same with another request: take the shared part out, or write a second small class, but do not copy the queue by hand.
- `ViewPreferences` and `SavingPreferences` remember settings in this browser under a key of their own and read a broken value as the default.
- `textToDiagramPages` in `tool-pages.ts` is typed for the two text pages; `/tools`, the preview's route and the messages go by it. The formatter is a third page of another kind, so the list of all tools needs a type of its own.
- `keepToolText` and `takeToolText` hand a text over through `sessionStorage`, which refuses over about 5 MB, and `app-text-to-diagram.svelte` takes one only in server mode.
- The first load is at 208,028 of 210,000 bytes and all JavaScript at 568,947 of 580,000: the page and its words load on demand, and the `start-page-modules` group in `vite.config.ts` is the first place to look when the first load grows.

## Code

Files: `apps/web/src/routes/tools/sql-formatter/+page.svelte` (new), `features/tools/` (`sql-formatter-page.svelte`, `app-sql-formatter.svelte`, `sql-formatter-state.svelte.ts`, `sql-formatter-preferences.svelte.ts`, `sql-formatter-options.svelte`, new; `tool-pages.ts`, `tools-page.svelte`, `app-text-to-diagram.svelte`), `i18n/tools-messages.ts`, `app-prefetch.ts`, the design preview's route, `CHANGELOG.md`.

1. **The page** (TL-01.1): input and output side by side, one above the other on a narrow screen, both in the monospaced font with their own scrolling; the output is read-only text a keyboard can reach and select. The dialect choice has the five databases and no Auto-detect; it is remembered with the options.
2. **The options** (TL-01.2), all eleven of the request, in a group that can be folded and is short at first: indent, keyword case and width are seen at once, the rest behind More options. Each is a native control with a label. Reset options brings the defaults back. A number outside its range is brought into it when the field is left.
3. **Remembered** in this browser under one key; a value the app does not know falls back to that option's default and the others stay.
4. **The answer**: the output follows a change of the text, the dialect or an option; the last output stays, marked as old, until the newest is there. An error takes the output's place with its line and column (TL-01.5), and its place can be gone to in the input. A text over the limit has its own message and is not formatted.
5. **Copy** (TL-01.6) puts exactly the output on the clipboard and shows Copied, said to screen readers too; when the browser refuses, the output is selected to copy by hand. Copy and Turn this into a diagram are disabled without an output of the newest text.
6. **Turn this into a diagram** opens SQL to diagram with the output and the dialect filled in, on both builds, handed over in memory, never in the address and not through `sessionStorage`, so a large text works too. Back returns to the formatter with its text.
7. **`/tools`** lists the formatter (IM-12.4), and the design preview shows the same page.
8. **CHANGELOG**: lines under Added for the tools pages and the formatter, when parts 1 and 2 did not write them already.
9. **Tests**: Vitest for the state, the preferences (every option, a broken value) and the options' ranges; `tools-sql-formatter.spec.ts` in `tests/e2e/` and `tests/server/` signed out: formatting, every option once, an unclosed string, Copy read back from the clipboard, the way to a diagram, the options after a reload, 360 px, the hosts the page asks (TL-01.1), no request holding a marker; both themes in `axe-every-screen.spec.ts`; the address directly on the Pages build.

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
