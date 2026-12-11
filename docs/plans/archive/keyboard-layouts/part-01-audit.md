# Part 1: Audit

## Goal

`coverage.md`: every registered shortcut on both pages, grouped by kind, with each layout's key events (US, UK, German, French; macOS Option included), what `apps/web/src/lib/commands/shortcuts.ts` matches today, the gap and the part that closes it. No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D3) and Handoff.
- `docs/plans/acceptance/01-canvas-editor.md` lines 810 to 816 (NV-09).
- `docs/plans/11-ui-architecture.md` lines 495 to 520 (Keyboard: the matching rule).
- `apps/web/src/lib/commands/shortcuts.ts` and `shortcuts.test.ts`, `commands/editor-commands.ts` (the real page's shortcuts), the preview's commands in `features/design-preview/preview-editor.svelte` (grep `shortcut:`), `commands/shortcut-format.ts`.

## Known facts

- (2026-12-11, adviser) NV-09.1 (scopes: canvas keys do nothing in fields and dialogs) is ticked. The menu task (#571, merged) added `Mod+Alt+N` (File > New diagram) and `isEnabledInMenus`; Ctrl/Cmd+Shift+\ toggles the left panel; Ctrl/Cmd+/ opens the shortcuts sheet; Shift+1 and Shift+2 fit and zoom to selection.
- (2026-12-11, adviser) Rule (11-ui-architecture.md): Alt/Option shortcuts match on `event.code` (Option changes the typed character on macOS); character shortcuts (`/`, `\`, `'`, `;`, `=`, `-`) match on `event.key`, with `event.code` as the fallback when the layout has no such key.

## Code

No code. In `coverage.md`:

- A table of every shortcut string both pages register (deduplicated), grouped: plain letters (`T`, `N`), Ctrl/Cmd letters (`Mod+Z`, `Mod+Shift+Z`, `Mod+K`), Shift with digits (`Shift+1`: on German `Shift+1` types `!` with `code` `Digit1`; on French the digit row needs Shift for digits), Alt/Option (`Mod+Alt+N`), character keys (`Mod+/`, `Mod+Shift+\`, `=`, `-`, and any `'` or `;`), Delete, Backspace, Escape and arrows.
- For each group and each layout: the `KeyboardEvent` the browser gives (`key`, `code`, `shiftKey`, `altKey`, `metaKey`/`ctrlKey`), from the layouts' published key maps (cite them; mark unverified values (verify)), and whether `shortcuts.ts` matches it now (read the code; where reading is not enough, write a throwaway Vitest under `~/prefetch/dbtablesketch/keyboard-layouts/`, never committed).
- Known hard cases to settle: French AZERTY digits (unshifted keys type `&é"'(-è_çà`), German `Z` and `Y` swapped (Ctrl/Cmd+Z must follow the printed `Z`, so `key`), German `/` is Shift+7 and `\` is AltGr+ß (no physical key: the `code` fallback), UK `\` next to left Shift (`IntlBackslash`), macOS Option+letter typing other characters.
- Under the table: "For part 2" (the matcher changes, smallest first, and the unit test cases as a table of events), "For part 3" (three to five e2e cases on both pages, each a dispatched event with `key` and `code`), and questions as Q1, Q2 (for example, what `Shift+1` should mean on AZERTY).
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/keyboard-layouts`.
2. Write `coverage.md` (clean stop point: after any group).
3. Add the two lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#102] audit the shortcuts on four keyboard layouts`), push, wait for CI.

## Done when

- `coverage.md` covers every shortcut group on the four layouts with a Planned in for every gap, and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two key map sources and two `path:line` references and confirm them.
- Tick this part in README Status and rewrite README Handoff.
