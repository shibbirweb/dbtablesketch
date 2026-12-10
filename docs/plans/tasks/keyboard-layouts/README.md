# keyboard-layouts Every shortcut works on the US, UK, German and French layouts (NV-09.2)

Delivers NV-09.2 for the 0.1.0 milestone: every shortcut works on the US, UK, German and French keyboard layouts, including Alt/Option shortcuts on macOS and character shortcuts such as `/`, `\`, `=` and `-`. The rule is already decided in `docs/plans/11-ui-architecture.md` (Keyboard, lines 505 to 511): Alt/Option shortcuts match on `event.code`; character shortcuts match on `event.key`, with `event.code` as the fallback when the layout has no such key. The matching lives in `apps/web/src/lib/commands/shortcuts.ts` (tests in `shortcuts.test.ts`), used by both pages through the command registry. NV-09.1 (scopes) is ticked. Independent of the canvas and theme tasks running beside it.

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue keyboard-layouts part N from docs/plans/tasks/keyboard-layouts/README.md.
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
| Worktree | `worktrees/keyboard-layouts` (runs beside the other 0.1.0 tasks; independent, owner 2026-12-11) | 2026-12-11 |
| Branch | `feat/keyboard-layouts` from `origin/develop` at `bc1e73e`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#102] summary` (NV-09 is #102) | 2026-12-11 |
| Pull request | #585 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #102; part sub-issues #582 to #584 (label `part`) under #102, in the Parts table | 2026-12-11 |
| Criteria | NV-09.2 in `docs/plans/acceptance/01-canvas-editor.md` (NV-09 at line 810) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/keyboard-layouts`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview matches keys by hand (`preview-editor.svelte` `handleShortcut`), not through `shortcuts.ts`; it is not changed here (D4). Its shortcuts are the reference for which keys exist.
- Do not touch `features/canvas/`, `arrange-tables.ts`, the history or the theme files (other tasks change them now).
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2 and PF-01.5 at 2,000 tables are known near-flakes: re-run them.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 and 3 fill Result | One row per shortcut group (letters, Ctrl/Cmd letters, Shift digits, Alt/Option, character keys `/ \ = - ' ;`, Delete and arrows) with what each layout's key events are (`key`, `code`, modifiers), what the matcher does today, the gap and the part that closes it |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #582 | `coverage.md`: every registered shortcut on both pages grouped by kind, each layout's `KeyboardEvent` (`key`, `code`) for it on US, UK, German and French (macOS Option included), and whether `shortcuts.ts` matches it today, with the gaps |
| 2 | `part-02-matching-and-unit-tests.md` | opus | #583 | `shortcuts.ts` matching as `11-ui-architecture.md` decides, with unit tests naming NV-09.2 that feed each layout's events for every shortcut group |
| 3 | `part-03-e2e-and-ready.md` | sonnet | #584 | E2e tests naming NV-09.2 that dispatch German and French key events (and macOS Option) for a few character and Option shortcuts on both pages, the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11): `coverage.md` with groups G1 to G7, gaps X1 to X9, the lists for parts 2 and 3, questions Q1 to Q3.
- [ ] Part 2 Matching and unit tests
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/keyboard-layouts`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 and 2 on Opus, part 3 on Sonnet. Reason: layout key tables and matching rules need care; part 3 is tests from listed steps.
- D3 (2026-12-11): layouts are tested with recorded `KeyboardEvent` values (`key`, `code`, modifiers) per layout, not by switching the OS layout. Reason: CI runs one layout; the browser hands the app exactly these values.
- D4 (2026-12-11, adviser, Q1 of `coverage.md`; the owner may change it): part 2 changes the real page's matcher only; the design preview keeps its own `handleShortcut` and its gaps (X3, X4, X5, X7, X8); part 3 runs on both pages only the cases both pass, the rest on the real page. Moving the preview onto `matchesShortcut` is a follow-up task needing the owner's approval (recorded in PROGRESS.md Next up). Reason: the preview is never changed without the owner; the owner asked the adviser not to wait (2026-12-11).
- D5 (2026-12-11, adviser, Q2): on German, the printed character wins: Ctrl/Cmd+Shift+# (which types `'`) is `Mod+'`, and the left panel toggles with Ctrl/Cmd+Shift+< (the key that prints `|`, `IntlBackslash`). Reason: 11-ui-architecture.md decides character keys follow the printed character.
- D6 (2026-12-11, adviser, Q3): French macOS Option shortcuts match on `event.code` as decided (Option + the `,` key toggles the minimap); no `getLayoutMap`. Reason: the decided rule, and `getLayoutMap` is Chromium only and asynchronous.

## Handoff

Each part replaces this section when it ends.

- Done: part 1. `coverage.md` lists every shortcut on both pages in seven groups (G1 to G7) with each layout's events, today's result on each page (the real page measured with a throwaway Bun test of `matchesShortcut`, the preview read from its handler) and nine gaps (X1 to X9). Real-page bugs found: DE Ctrl/Cmd+Y undoes (X1), FR Ctrl/Cmd+Q selects all (X2), DE Ctrl/Cmd+- opens the shortcuts sheet (X6), UK printed `\` does not toggle the panel (X7), DE Ctrl/Cmd+Shift+# matches two commands (X8), DE has no panel toggle key (X9), FR Alt + printed M does nothing (X4). No code changed.
- Left: part 2 (the four matcher changes and the unit test table in `coverage.md`, For part 2; files `shortcuts.ts`, `shortcuts.test.ts`, `command-registry.ts`, `command-registry.test.ts`), then part 3 (the six e2e cases in For part 3).
- Decisions: D1 to D3; D4 to D6 added by the adviser after part 1 (Q1 to Q3, the recommended options). The plan's rule "the design preview registers its own commands through the same matcher" does not hold: the preview matches keys by hand in `preview-editor.svelte` (`handleShortcut`), with its own gaps (Q1).
- Files: `coverage.md`, this README.
- Open questions: Q1 (the preview keeps its own gaps unless the owner approves moving it onto `matchesShortcut`; recommended: real page only now, a follow-up for the preview), Q2 (DE Ctrl/Cmd+Shift+#: recommended `Mod+'` wins by printed key, the panel on Ctrl/Cmd+Shift+<), Q3 (FR macOS Option+M stays on the `,` key, as the decided code rule gives; recommended: keep). Part 2's Code depends on Q2; Q1 decides which part 3 cases run on the preview.
