# light-and-dark-theme The light and dark theme pass their checks (TH-01)

Delivers TH-01.1 and TH-01.2 for the 0.1.0 milestone: the app follows the system theme by default, View > Theme switches between System, Light and Dark and remembers the choice; every screen, the canvas, table colors, note colors and dialogs pass contrast checks in both themes. A theme toggle exists (`packages/ui/src/lib/components/theme/theme-toggle.svelte`), the neutral dark theme is shared with the website (`packages/ui/src/theme.css`), and axe already runs on the diagram list and the editor in light and dark (`apps/web/tests/e2e/app-shell.spec.ts:28`). Independent of the canvas task beside it. Not in this plan: TH-04 (keyboard and screen readers).

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue light-and-dark-theme part N from docs/plans/tasks/light-and-dark-theme/README.md.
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
| Worktree | `worktrees/light-and-dark-theme` (runs beside the other 0.1.0 tasks; independent, owner 2026-12-11) | 2026-12-11 |
| Branch | `feat/light-and-dark-theme` from `origin/develop` at `91f8589`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the criterion the commit serves: TH-01 #259 | 2026-12-11 |
| Pull request | #581 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #259; part sub-issues #578 to #580 (label `part`) under #259, in the Parts table | 2026-12-11 |
| Criteria | TH-01.1, TH-01.2 in `docs/plans/acceptance/07-platform.md` (TH-01 at line 66) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/light-and-dark-theme`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview (`/d/online-shop`, `features/design-preview/`) is the reference: the real editor matches it in look and behavior; where a criterion and the preview disagree, the preview wins: write it in `coverage.md` for the adviser, never change the preview without the owner's approval (ask through a Q in `coverage.md`).
- UI code reaches the core only through `CoreClient` and `CoreSession`.
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2 (`relationships.spec.ts`) and PF-01.5 at 2,000 tables are known near-flakes: re-run them, do not change them here.
- No em-dash characters in any file.
- Do not touch `features/canvas/`, `arrange-tables.ts`, the history (`core/ts-core/history.ts`) or `commands/shortcuts.ts` (other tasks change them now).
- A color change that would change how the design preview looks needs the owner's approval first: list it as a Q in `coverage.md` and stop for the adviser.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 and 3 fill Result | One row per criterion part: `| Criterion | What it asks | What exists (path:line) | What the design preview does | Gap | Planned in | Result |`; Gap `none` when the code already meets it and only a test is missing |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #578 | `coverage.md`: TH-01.1 (system default, View > Theme with three choices, remembered) and TH-01.2 (contrast of every screen, the canvas, each table color and note color, dialogs, in both themes, measured with axe's color-contrast rule and by computing the palette's ratios) against the code and the preview, with the failing pairs |
| 2 | `part-02-theme-fixes.md` | opus | #579 | The gaps closed (View > Theme as the preview does it; the colors the owner approves where contrast fails), with a unit test naming TH-01.2 that checks every palette pair's contrast ratio |
| 3 | `part-03-e2e-and-ready.md` | sonnet | #580 | E2e tests naming TH-01.1 (system default emulated, the three choices, remembered after a reload) and TH-01.2 (axe color-contrast on every screen and dialog in both themes), the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order: 2 and 3 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11)
- [x] Part 2 Theme fixes (2026-12-11)
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/light-and-dark-theme`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): the plan starts with an audit against the code and the design preview. Reason: much of the editor is built under other features; tests for what exists are cheaper than rebuilding it.
- D3 (2026-12-11): parts 1 and 2 on Opus, part 3 on Sonnet. Reason: contrast fixes touch shared colors and need judgment; part 3 is tests from listed steps.
- D4 (2026-12-11, owner, Q1 to Q3 of `coverage.md`): yes to the light `--warning` `#975406` (Q1); yes to `--destructive` light `#b91c1c`, dark `#fca5a5` and the button's dark tints `/10` and `/20` (Q2); the owner approves the design preview and the website changing with these tokens. Q3: TH-01.2 covers text contrast plus meaningful icons and lines (3:1); field and card outlines are left for TH-04 or a later accessibility pass, so TH-01.2 is reworded to say so.
- D5 (2026-12-11, part 2): a table color from outside the palette tints its header at 8%, not the 10% `coverage.md` suggested; palette colors keep 12%. Reason: the unit test also checks the issue badge on an imported color's header, and at 10% the light `--warning` on a black table is 4.35:1; at 8% black, white and pure hues pass in both themes (lowest 4.61). The design preview only uses palette colors, so it does not change.

## Handoff

Each part replaces this section when it ends.

- Done: part 2, every check green on `3370ab2` (29 pass, the parity shards and the website jobs too; PF-03.1, the 1 MB SQL import, was over its 1000 ms budget once at 1129 ms and passed on a re-run: it failed the same way on `develop` run 48651644762, so it is a runner-speed near-flake, not this change). The approved colors (D4): light `--warning` `#975406`, `--destructive` light `#b91c1c` and dark `#fca5a5` (`packages/ui/src/theme.css`), the destructive button's dark tints `/10` and `/20` (`button.svelte`), Print's warning fallback (`image-export/image-colors.ts`). An outside-palette table color's header at 8% (D5) through `tableHeaderTintPercent` (`canvas-ui/table-card/table-card-model.ts`), used by `table-card.svelte` and `image-export/svg-tables.ts`. New `apps/web/src/lib/theme/theme-contrast.test.ts`: 7 `TH-01.2` tests in each theme (tokens on every surface, table headers, imported colors, notes, group headers, destructive tints read from the components, lines), all passing; before the fixes it failed on exactly the audited pairs plus three neighbours (`?` on a highlighted row 4.45, the badge on a black or uncolored header). Field borders unchanged (D4). `coverage.md` Result filled for the 7 rows part 2 owns.
- Left: part 3 (e2e for TH-01.1 and axe `color-contrast` per `coverage.md` For part 3; the CHANGELOG line applies, since colors changed; then ready).
- Decisions: D1 to D4; D5 (outside colors at 8%).
- Files: `theme.css`, `button.svelte`, `table-card-model.ts`, `table-card.svelte`, `svg-tables.ts`, `image-colors.ts`, `theme-contrast.test.ts`, `coverage.md`, this README.
- Open questions: none.
