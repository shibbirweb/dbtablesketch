# menu-bar-and-left-panel The menu bar and the left panel as the 0.1.0 criteria ask (NV-05, NV-01)

Delivers NV-05.1, NV-05.2 and NV-01.1 for the 0.1.0 milestone: the menu bar has File, Edit, View and Help with the listed items, every item shows its shortcut and is disabled when not available; the left panel has Tables and Inspector tabs, resizes, toggles with Ctrl/Cmd+Shift+\ and remembers its width and state. Both exist in some form (`features/shell/menu-bar.svelte`, `features/shell/left-panel.svelte`, the commands in `commands/editor-commands.ts`). Independent of the canvas task running beside it; touches the shell, not `features/canvas/`. Not in this plan: menu items for features of later phases.

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue menu-bar-and-left-panel part N from docs/plans/tasks/menu-bar-and-left-panel/README.md.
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
| Worktree | `worktrees/menu-bar-and-left-panel` (runs beside the other 0.1.0 tasks; independent, owner 2026-12-11: "use multi session with worktree for complete tasks in parallel") | 2026-12-11 |
| Branch | `feat/menu-bar-and-left-panel` from `origin/develop` at `9386463`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the criterion the commit serves: NV-05 #98, NV-01 #94 | 2026-12-11 |
| Pull request | #571 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #98, #94; part sub-issues #564 to #566 (label `part`) under #98, in the Parts table | 2026-12-11 |
| Criteria | NV-05.1, NV-05.2, NV-01.1 in `docs/plans/acceptance/01-canvas-editor.md` (NV-01 at line 769, NV-05 at line 790) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/menu-bar-and-left-panel`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview (`/d/online-shop`, `features/design-preview/`) is the reference: the real editor matches it in look and behavior; where a criterion and the preview disagree, the preview wins: write it in `coverage.md` for the adviser, never change the preview.
- UI code reaches the core only through `CoreClient` and `CoreSession`.
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2 (`relationships.spec.ts`) is a known flake: re-run it, do not fix it here.
- No em-dash characters in any file.
- Do not touch `features/canvas/`, `locateTable` or the search command (the `locate-and-search` task changes them now); a menu item that opens search calls the existing command.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 and 3 fill Result | One row per criterion: `| Criterion | What it asks | What exists (path:line) | What the design preview does | Gap | Planned in | Result |`; Gap `none` when the code already meets it and only a test is missing |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #564 | `coverage.md`: every menu and item NV-05.1 lists, each item's shortcut and disabled state (NV-05.2), and NV-01.1's tabs, resize, shortcut and remembered state, against the code and the design preview, with the gaps |
| 2 | `part-02-menus-and-panel.md` | opus | #565 | The gaps closed as the preview does them, from `coverage.md`; unit tests for the menu model (items, shortcuts, disabled rules) where it is pure |
| 3 | `part-03-e2e-and-ready.md` | sonnet | #566 | E2e tests on both pages naming NV-05.1, NV-05.2 and NV-01.1 from listed steps, the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order: 2 and 3 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11: `coverage.md`, 10 rows, Q1 and Q2 open for the adviser)
- [ ] Part 2 Menus and panel (2026-12-11: code pushed, waiting for CI)
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/menu-bar-and-left-panel`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): the plan starts with an audit against the code and the design preview, as the dialect and schema issue plans did. Reason: much of the editor is built under other features; tests for what exists are cheaper than rebuilding it.
- D3 (2026-12-11): parts 1 and 2 run on Opus, part 3 on Sonnet. Reason: the audit and preview parity need judgment; part 3 writes tests from the steps the adviser lists.
- D4 (2026-12-11, adviser, Q1 of `coverage.md`): File > New on the real page goes to the diagram list with the New diagram dialog open (the list owns where new diagrams are saved, PG-11.4), through a `?new` parameter the list removes with `replaceState`, as the `?driver=` link does (DB-05.1). Reason: one place makes new diagrams; the preview's item has no action to copy.
- D5 (2026-12-11, adviser, Q2 of `coverage.md`): Edit > Select all stays on the real page (the criterion lists it and it works); it is tested on the real page only. Reason: the preview's menu lacks it but the parity comparisons already pass with it; removing a working command for parity is the owner's call.

## Handoff

Each part replaces this section when it ends.

- Done: part 1. `coverage.md` has 10 rows (NV-05.1 File, Edit, View, Help; NV-05.2 shortcuts and disabled; NV-01.1 tabs, resize, toggle, remembered) with `path:line` evidence on both pages, checked on `6efcaad` (no drift from `origin/develop` `9386463`). Both pages render the same `menu-bar.svelte` and `left-panel.svelte`; they differ only in the commands they register. Gaps: the real page has no File > New (the preview has it, with no `run`); real Edit > Group and View > Zoom to selection are enabled with nothing selected (the preview disables Group, and Ctrl/Cmd+G must keep its toast, so the menu needs its own rule); small fixes (checkbox items drop a shortcut, Export... has a literal shortcut, the resize drag does not end on `pointercancel`). NV-01.1 needs only e2e tests.
- Left: part 2 (the "For part 2" list in `coverage.md`, items 1 to 4 now, item 5 after Q1), then part 3 (the "For part 3" list).
- Decisions: D1 to D3; D4 and D5 added by the adviser after part 1 (Q1, Q2).
- Files: `coverage.md` (new), this README.
- Open questions: Q1 in `coverage.md`, what File > New does on the real page (suggestion: go to the list page with the New diagram dialog open). Q2, Select all is in the criterion and the real Edit menu but not in the preview's (suggestion: keep it on the real page, test it there only).
