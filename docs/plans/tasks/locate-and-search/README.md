# locate-and-search Locating pulses a highlight, and Ctrl/Cmd+F searches (CV-08, NV-07)

Delivers CV-08.1, CV-08.2 and NV-07.1 for the 0.1.0 milestone: locating an object (from the Tables list, search or the Issues panel) centers it and pulses a highlight for about a second, shown without animation under reduced motion; Ctrl/Cmd+F opens search over tables and columns with fuzzy matching, and choosing a result locates it. `locateTable` exists in the real editor (`features/shell/diagram-editor.svelte:864`) and the inspector (`features/inspector/inspector-panel.svelte:45`); `Mod+F` is a registered command (`commands/editor-commands.ts:352`, the preview's `preview-editor.svelte:489`); NV-07.2 (the Tables list search dims the canvas) is done. Canvas work: no other canvas task runs beside it. Not in this plan: the command palette's locate (Phase 2).

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue locate-and-search part N from docs/plans/tasks/locate-and-search/README.md.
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
| Worktree | `worktrees/locate-and-search` (runs beside the other 0.1.0 tasks; independent, owner 2026-12-11: "use multi session with worktree for complete tasks in parallel") | 2026-12-11 |
| Branch | `feat/locate-and-search` from `origin/develop` at `9386463`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the criterion the commit serves: CV-08 #8, NV-07 #100 | 2026-12-11 |
| Pull request | #570 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #8, #100; part sub-issues #561 to #563 (label `part`) under #8, in the Parts table | 2026-12-11 |
| Criteria | CV-08.1, CV-08.2, NV-07.1 in `docs/plans/acceptance/01-canvas-editor.md` (CV-08 at line 64, NV-07 at line 803) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/locate-and-search`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview (`/d/online-shop`, `features/design-preview/`) is the reference: the real editor matches it in look and behavior; where a criterion and the preview disagree, the preview wins: write it in `coverage.md` for the adviser, never change the preview.
- UI code reaches the core only through `CoreClient` and `CoreSession`.
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2 (`relationships.spec.ts`) is a known flake: re-run it, do not fix it here.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 and 3 fill Result | One row per criterion: `| Criterion | What it asks | What exists (path:line) | What the design preview does | Gap | Planned in | Result |`; Gap `none` when the code already meets it and only a test is missing |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #561 | `coverage.md`: CV-08.1, CV-08.2 and NV-07.1 against the code and the design preview (what locating does today on both pages, what Mod+F opens, fuzzy matching), the gaps and the part that closes each |
| 2 | `part-02-locate-and-search.md` | opus | #562 | The gaps closed as the preview does them: the locate pulse with its reduced motion form, and Ctrl/Cmd+F search with fuzzy matching that locates; unit tests where logic is pure (fuzzy matching) |
| 3 | `part-03-e2e-and-ready.md` | opus | #563 | E2e tests on both pages naming CV-08.1, CV-08.2 (reduced motion emulated) and NV-07.1, the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order: 2 and 3 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11, `coverage.md`; Q1 and Q2 open for the adviser before part 2)
- [x] Part 2 Locate and search (2026-12-11, Locate button in the open table header; CI green on `18294c7`)
- [ ] Part 3 E2e and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/locate-and-search`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): the plan starts with an audit against the code and the design preview, as the dialect and schema issue plans did. Reason: much of the editor is built under other features; tests for what exists are cheaper than rebuilding it.
- D3 (2026-12-11): all three parts run on Opus. Reason: canvas behavior and preview parity (the owner's rule for Sonnet: only mechanical parts).
- D4 (2026-12-11, adviser, Q1 of `coverage.md`): CV-08.1 and CV-08.2 are reworded to what the design preview does (select, which highlights, and center; with reduced motion the view moves at once); no pulse. Reason: the preview has no pulse, the table card is shared, and the preview is never changed without the owner (as schema-issues D4). The owner may later ask for a pulse on both pages.
- D5 (2026-12-11, adviser, Q2 of `coverage.md`): NV-07.1 is reworded to the preview's matching (a name holding the typed text, ignoring case, as NV-07.2), and "(fuzzy)" is dropped from `11-ui-architecture.md`. Reason: the preview and the ticked NV-07.2 match that way; the preview wins.

## Handoff

Each part replaces this section when it ends.

- Done: part 2. The real open table header has the Locate button as the design preview's (`apps/web/src/lib/features/tables-panel/table-list-item.svelte:221` to `:228`: `CrosshairIcon`, `iconButton`, `messages.locateTable(tableName)`, after rename and before the more menu, shown while renaming as in the preview), running the row's existing `openTable` (select, keep open, `viewport.centerOn`), so no second locate path. No pure helper changed, so no Vitest test; part 3 tests it in e2e. `coverage.md` Result filled for CV-08.1 centers, CV-08.1 pulse (D4) and NV-07.1 fuzzy (D5). `bun run check` and the tables-panel Vitest tests (29) pass; CI passed on `18294c7`, every job including both parity shards and CodeQL.
- Left: part 3 (e2e for CV-08.1, including the new Locate button, CV-08.2 and NV-07.1 per `coverage.md` For part 3; the CHANGELOG line for the Locate button; the pull request ready).
- Decisions: none new.
- Files: `apps/web/src/lib/features/tables-panel/table-list-item.svelte`, `coverage.md`, this README.
- Open questions: none. Note for the adviser: the preview's open table header also has Show comment fields and Show link details buttons that the real header lacks; outside this plan.
