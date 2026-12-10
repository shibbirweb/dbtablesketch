# memory-panel Memory and performance panel (PF-02)

Delivers PROGRESS.md Next up 1: an opt-in panel that shows how much the browser is using (D12, details decided by the owner 2026-12-10). When turned on, the status bar shows a short summary (core memory and frame rate); clicking it opens a popover with every metric of D12's table, "not available in this browser" where the browser does not expose one; past 80% of a known limit the summary turns amber and one toast per session suggests the simpler view or Save to file. Not in this plan: the Rust core's WASM memory (the Rust core does not exist yet; the panel reads it from `stats` once it does), `measureUserAgentSpecificMemory()` (needs cross-origin isolation, server mode later), the design preview (it gets no panel, D12).

The work is split into 4 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue memory-panel part N from docs/plans/tasks/memory-panel/README.md.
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
| Worktree | `worktrees/memory-panel` | 2026-12-10 |
| Branch | `feat/memory-panel` from `origin/develop` at `be8318a`; every part pulls it first | 2026-12-10 |
| Commits | `<type>:[#257] summary` (#257 is the PF-02 feature issue) | 2026-12-10 |
| Pull request | #523 (draft; part 4 marks it ready) | 2026-12-10 |
| CI | every part | 2026-12-10 |
| Issues | feature #257 PF-02; part sub-issues in the Parts table (label `part`) | 2026-12-10 |
| Criteria | PF-02.1 to PF-02.3 in `docs/plans/acceptance/07-platform.md` (lines 54 to 56); D12 in `docs/plans/04-decisions.md` (the "Where it shows and how it warns" block) | 2026-12-10 |

No part changes the design preview (`apps/web/src/lib/features/design-preview/`, `/d/online-shop`). The preview renders the same `EditorStatusBar`, so the summary arrives through a new optional snippet only the real editor passes; the preview's status bar stays as it is.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/memory-panel`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- UI code reaches the core only through `CoreClient` and `CoreSession`; state lives in rune-based classes provided through context; components render props (10-architecture.md, Frontend patterns). Browser APIs (`performance.memory`, `navigator.deviceMemory`, `navigator.storage.estimate()`, `requestAnimationFrame`) are read only through the sources object of part 1, so tests replace them.
- The panel costs nothing while it is off: no timer, no frame loop, no `stats` request.
- New e2e tests go in the spec file the part names, never appended to an existing large spec.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-metrics.md` | opus | #519 | `MemoryMonitor`: every D12 metric read through injected sources every 2 s while started, the TypeScript core's memory in `stats`, unit tests naming PF-02.2 |
| 2 | `part-02-setting-summary-and-popover.md` | opus | #520 | View > Memory and performance (remembered), the status bar summary and its popover with every metric (PF-02.1, PF-02.2 in the UI) |
| 3 | `part-03-warning.md` | sonnet | #521 | Past 80% of a known limit: the amber summary and one toast per session (PF-02.3), unit tests |
| 4 | `part-04-end-to-end-and-ready.md` | sonnet | #522 | `performance-memory-panel.spec.ts` for PF-02.1 to PF-02.3, the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order: 2 renders what 1 measures, 3 adds to 2's summary, 4 tests the whole.

## Status

- [x] Plan drafted 2026-12-10.
- [x] Part 1 Metrics (2026-12-10, CI green on `8df9abc`)
- [x] Part 2 Setting, summary and popover (2026-12-10, CI green on `fb7b69f`)
- [ ] Part 3 Warning
- [ ] Part 4 End-to-end tests and ready

## Decisions

- D1 (2026-12-10): every part commits and pushes to `feat/memory-panel`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-10): parts 1 and 2 run on Opus, parts 3 and 4 on Sonnet. Reason: 1 and 2 decide the sources, the core's memory and the shared status bar; 3 is a small rule with exact code, 4 tests listed steps.
- D3 (2026-12-10): "turned on in settings" (PF-02.1) is a checked item in the View menu, `View > Memory and performance`, remembered with the layout in browser storage. Reason: Phase 1 has no settings screen; the View menu already holds the app's settings (Theme, TH-01.1) and the checked item pattern exists (File > Autosave).
- D4 (2026-12-10): core memory is `stats.wasm_memory_bytes` when it is above 0 (the Rust core). The TypeScript core reports 0 there and adds `core_heap_bytes`, its worker's used JS heap from `performance.memory` where the worker has it (Chromium; verify in CI), so the panel shows the core's memory today and "not available in this browser" elsewhere. Reason: PF-02.2 asks for core memory now, and the Rust core keeps the field D12 names.

## Handoff

Each part replaces this section when it ends.

- Done: part 2. View > Memory and performance (`view.memoryPanel`, a checked item after Fullscreen) toggles `LayoutState.isMemoryPanelShown`, off by default and remembered in `dbtablesketch.editor-layout`. When on, the real editor's status bar shows `MemorySummary` (test id `memory-summary`, text like `Core 24 MB, 60 fps`, `Core n/a` and `fps n/a` when null); clicking it opens a popover (test id `memory-details`, title "Memory and performance") with a `<dl>` of nine rows: Core memory, JS heap (`used of limit`), Device memory (`8 GB`), Storage (`used of quota`), Frame rate, Tables, Columns, Relationships, Rendered objects; a null value reads "not available in this browser". Unit tests: `PF-02.2 sizes read in KB, MB and GB`, `PF-02.2 a negative size reads as zero` (`memory-format.test.ts`), `PF-02.1 the memory panel is off by default`, `PF-02.1 turning the memory panel on is remembered for the next visit` (`layout-state.svelte.test.ts`). Every check, e2e and CodeQL green on `fb7b69f`.
- For part 3: `MemorySummary` already takes `isWarning?: boolean`; when true the trigger gets `text-warning` (amber) in place of `hover:text-foreground`. The editor renders it in the `memorySummary` snippet in `diagram-editor.svelte` (declared just above `{#if !layout.isPresenting}`), as `<MemorySummary snapshot={memoryMonitor.snapshot} />`; pass `isWarning` there. The toast import (`toast` from `@dbtablesketch/ui/components/ui/sonner/index.js`) is already in `diagram-editor.svelte`. The monitor runs from an `$effect` while `layout.isMemoryPanelShown && session.documentId !== null`, and stops on destroy.
- For part 4: the design preview has no View menu item (its own commands do not register `view.memoryPanel`) and its status bar is unchanged (the `memorySummary` snippet is passed only by the real editor; without it the warnings button keeps `ml-auto`). The popover is a new shadcn-svelte component in `packages/ui/src/lib/components/ui/popover/` (generated with `shadcn-svelte@1.8.1`, no new dependencies; `bits-ui` was already there). No CHANGELOG line yet (part 4 adds it).
- Left: parts 3 and 4.
- Decisions: D1 to D4; no new ones.
- Files: `apps/web/src/lib/state/layout-state.svelte.ts`, `apps/web/src/lib/state/layout-state.svelte.test.ts`, `apps/web/src/lib/commands/command-registry.ts`, `apps/web/src/lib/commands/editor-commands.ts`, `apps/web/src/lib/features/shell/menu-bar.svelte`, `apps/web/src/lib/features/shell/memory-format.ts`, `apps/web/src/lib/features/shell/memory-format.test.ts`, `apps/web/src/lib/features/shell/memory-summary.svelte`, `apps/web/src/lib/features/shell/editor-status-bar.svelte`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/i18n/en.ts` (`menus.memoryPanel`, the `memory` group), `packages/ui/src/lib/components/ui/popover/`.
- Open questions: none.
