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
- [ ] Part 2 Theme fixes
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/light-and-dark-theme`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): the plan starts with an audit against the code and the design preview. Reason: much of the editor is built under other features; tests for what exists are cheaper than rebuilding it.
- D3 (2026-12-11): parts 1 and 2 on Opus, part 3 on Sonnet. Reason: contrast fixes touch shared colors and need judgment; part 3 is tests from listed steps.
- D4 (2026-12-11, owner, Q1 to Q3 of `coverage.md`): yes to the light `--warning` `#975406` (Q1); yes to `--destructive` light `#b91c1c`, dark `#fca5a5` and the button's dark tints `/10` and `/20` (Q2); the owner approves the design preview and the website changing with these tokens. Q3: TH-01.2 covers text contrast plus meaningful icons and lines (3:1); field and card outlines are left for TH-04 or a later accessibility pass, so TH-01.2 is reworded to say so.

## Handoff

Each part replaces this section when it ends.

- Done: part 1. `coverage.md` has 11 rows (3 for TH-01.1, 8 for TH-01.2) checked on `2116de6`, no source drift from `91f8589`. TH-01.1 is already met on every page (mode-watcher defaults to System and stores the choice; View > Theme with System, Light, Dark is in the shared menu bar of both editor pages): only tests are missing. TH-01.2: 298 palette pairs computed in both themes; the failing ones are the light `--warning` on tinted surfaces (issue badge on five table headers 4.27 to 4.45, the nullable `?` on a selected row 4.16), `--destructive` on its own tint (dark 3.95 at rest and focused, hovered dark 3.30 and light 4.07), an imported near white table color in dark (4.45), and field borders under 3:1 (not text). Notes, groups, lines and every other text pass. No code changed.
- Left: part 2 (unit test of every pair, then the fixes the owner approves), part 3 (e2e for TH-01.1 and axe color-contrast on every color and the dialogs and menus not yet checked in dark, then ready).
- Decisions: D1 to D3; D4 (owner: Q1 yes, Q2 yes, Q3 text only) added after part 1.
- Files: `coverage.md` (rows, Q1 to Q3, For part 2, For part 3), this README.
- Open questions: Q1 (a darker light `--warning`, `#975406`), Q2 (`--destructive` light `#b91c1c`, dark `#fca5a5`, the button's dark tints `/10` and `/20`) and Q3 (field borders: keep TH-01.2 to text contrast, suggested, or a stronger `--input`) in `coverage.md`; Q1 and Q2 change how the design preview looks, so part 2 needs the owner's answers before those fixes. Part 2's step 4 (an imported color's header at 10%) needs no answer.
