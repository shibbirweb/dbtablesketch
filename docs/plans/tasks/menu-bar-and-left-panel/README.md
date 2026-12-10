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
- [x] Part 2 Menus and panel (2026-12-11: File > New, menu-only rules for Group and Zoom to selection, shortcut and resize fixes; CI green on `a81d7c4`)
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/menu-bar-and-left-panel`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): the plan starts with an audit against the code and the design preview, as the dialect and schema issue plans did. Reason: much of the editor is built under other features; tests for what exists are cheaper than rebuilding it.
- D3 (2026-12-11): parts 1 and 2 run on Opus, part 3 on Sonnet. Reason: the audit and preview parity need judgment; part 3 writes tests from the steps the adviser lists.
- D4 (2026-12-11, adviser, Q1 of `coverage.md`): File > New on the real page goes to the diagram list with the New diagram dialog open (the list owns where new diagrams are saved, PG-11.4), through a `?new` parameter the list removes with `replaceState`, as the `?driver=` link does (DB-05.1). Reason: one place makes new diagrams; the preview's item has no action to copy.
- D5 (2026-12-11, adviser, Q2 of `coverage.md`): Edit > Select all stays on the real page (the criterion lists it and it works); it is tested on the real page only. Reason: the preview's menu lacks it but the parity comparisons already pass with it; removing a working command for parity is the owner's call.

## Handoff

Each part replaces this section when it ends.

- Done: part 2, in `a81d7c4` (all 29 CI checks pass, parity shards included). `coverage.md` "For part 2" items 1 to 5 as written, Result filled for NV-05.1 File, NV-05.2 shortcuts, NV-05.2 disabled and NV-01.1 resize:
  - Item 1: the checkbox branch of `features/shell/menu-bar.svelte` shows a shortcut when the item has one.
  - Item 2: Export... reads `file.export`'s shortcut through `exportShortcut`, falling back to `Mod+E`. The preview's `file.export` has no shortcut, so without the fallback the preview's Export... would lose `Mod+E` and stop matching. This is the one change from the Code section.
  - Item 3: the resize drag in `left-panel.svelte` also ends on `pointercancel` and `lostpointercapture`.
  - Item 4: `isEnabledInMenus` on `EditorCommand` (`commands/command-registry.ts`). Only `menu-bar.svelte` reads it. It is set on `edit.group` (a selected table) and on `view.zoomToSelection` (a selection or a line). Keys, the zoom-level menu and the command palette still use `isAvailable`, so Ctrl/Cmd+G and Shift+2 still toast.
  - Item 5 (D4): `file.new` "New diagram" (`Mod+Alt+N`) comes first in `commands/editor-commands.ts` and runs the new `startNewDiagram` dependency. In `diagram-editor.svelte` that is `goto(newDiagramAddress(resolve("/")))`. On the list page (`routes/+page.svelte`), `afterNavigate` checks `asksForNewDiagram` on every navigation type, after the driver-link check (which still runs only on "enter"), and before reopening the last diagram. It removes `?new` with `replaceState` and sets `isNewDiagramOpen`. The helpers are in the new `features/diagrams/new-diagram-link.ts`.
  - The real command palette now lists "New diagram" with the other menu commands, after its lead actions.
- Tests: `commands/command-registry.test.ts` ("NV-05.2 a command enabled by key but not in menus still runs from its shortcut") and `features/diagrams/new-diagram-link.test.ts` (2 tests, NV-05.1).
- Left: part 3, the "For part 3" list in `coverage.md`. Two notes for its tests: File > New on the real side can also be checked by choosing it and expecting the list page with the "New diagram" dialog open. View > Zoom to selection is disabled with nothing selected, on the real side only (the preview has no such item).
- Decisions: D1 to D5, none added.
- Files: `apps/web/src/lib/commands/{command-registry.ts,command-registry.test.ts,editor-commands.ts}`, `apps/web/src/lib/features/shell/{menu-bar.svelte,left-panel.svelte,diagram-editor.svelte}`, `apps/web/src/lib/features/diagrams/{new-diagram-link.ts,new-diagram-link.test.ts}`, `apps/web/src/routes/+page.svelte`, `coverage.md`, this README.
- Open questions: none.
