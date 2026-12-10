# schema-issues The schema issue criteria EX-12 checked, finished and tested

Delivers a Phase 1 gap found on 2026-12-11: EX-12 (schema issue detection) has no ticked criterion, although much of it exists: the TypeScript core has rules for all twelve issue codes of `09-core-interface.md` (`apps/web/src/lib/core/ts-core/validation/`), the Issues panel lists issues with a locate button (`features/issues/issues-panel.svelte`), and tables show a badge (CV-23, ticked). This plan checks each criterion against the code first, then fills what is missing and adds tests that name the criteria. Independent of the CI and dialect tasks running beside it (owner, 2026-12-11: "run another worktree for independent feature"). Not in this plan: the attribute rule the dialect does not support (joins later, `09-core-interface.md`), the Rust core's validation, the locate pulse (CV-08).

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue schema-issues part N from docs/plans/tasks/schema-issues/README.md.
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
| Worktree | `worktrees/schema-issues` (runs beside the CI and dialect tasks; independent, owner 2026-12-10 and 2026-12-11) | 2026-12-11 |
| Branch | `feat/schema-issues` from `origin/develop` at `0b3cc88`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#245] summary` (EX-12 is #245) | 2026-12-11 |
| Pull request | #546 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #245; part sub-issues #543 to #545 (label `part`) under #245 | 2026-12-11 |
| Criteria | EX-12.1, EX-12.2, EX-12.3 in `docs/plans/acceptance/03-import-export.md` | 2026-12-11 |

The design preview's Issues panel, badges and export dialog (`features/design-preview/`, `preview-issues.ts`) are the reference for how the real editor shows issues; no part changes the preview.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/schema-issues`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- UI code reaches the core only through `CoreClient` and `CoreSession`; a new validation rule is a new entry in the rule registry (`validation/validation-rule.ts`), never a growing `if` chain (AGENTS.md, Architecture).
- Where a criterion and the design preview disagree, the preview wins: write it in `coverage.md` for the adviser, do not change the preview.
- Do not touch the type catalog files (`ts-core/type-catalog/`) or the start page: the `dialect-criteria` task changes them now.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 and 3 fill Result | One row per criterion part (EX-12.1 per issue code, EX-12.2, EX-12.3): `| Criterion | What it asks | What exists (path:line) | Gap | Planned in | Result |`; Gap `none` when the code already meets it and only a test is missing |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #543 | `coverage.md`: EX-12.1 (each of the twelve codes, with object ids, after every change), EX-12.2 and EX-12.3 against the code and the preview, with the gaps and which part closes each |
| 2 | `part-02-core-rules.md` | opus | #544 | The core's gaps closed and a unit test per issue code naming EX-12.1 (the code, its object ids, reported after a change and cleared after the fix) |
| 3 | `part-03-panel-export-and-ready.md` | opus | #545 | The Issues panel lists every core issue and locates its object, badges follow, the export dialog shows the count and exports anyway (EX-12.2, EX-12.3), e2e tests on both pages, the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order: 2 and 3 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11: `coverage.md`, 14 rows, Q1 and Q2 for the adviser)
- [ ] Part 2 Core rules
- [ ] Part 3 Panel, export and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/schema-issues`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 and 3 run on Opus, part 2 on Sonnet. Reason: the audit and the panel's preview parity need judgment; part 2 writes unit tests from the audit's exact list (the adviser may move it to Opus if the audit finds rule gaps that need design).
- D3 (2026-12-11): the plan starts with an audit, not with code. Reason: the rules, the panel and the badges exist; tests for what exists are cheaper than rebuilding it (as in `dialect-criteria`).
- D4 (2026-12-11, adviser, Q1 of `coverage.md`): EX-12.3 is reworded to what the design preview does: the status bar shows the issue count, the export dialog exports a diagram with issues as it is (no count in the dialog), and issues never block editing or saving. The shared export dialog is not changed. Reason: the preview wins and is never changed without the owner (AGENTS.md); the owner may later ask for the count in both. Also: issues name their table in `object_ids` as coverage.md's For part 2 item 3 says, unless the preview comparison shows a badge the preview does not have.
- D5 (2026-12-11, adviser, Q2 of `coverage.md`): the preview's three extra warnings (an `_id` column without a relationship, a foreign key without an index, a one-to-one `from` column that is not unique) and its one-click fixes become a task of their own after this plan, recorded in PROGRESS.md Next up. Reason: EX-12 does not ask for them and they need data model and protocol changes.
- D6 (2026-12-11, adviser): part 2 runs on Opus, not Sonnet (D2 allowed it). Reason: its table ids change what the badges count, which the preview comparison checks.

## Handoff

- Done: part 1. `coverage.md` has the fourteen rows (twelve EX-12.1 codes, EX-12.2, EX-12.3) checked on `5231a5e` with `path:line` evidence, a Planned in for each gap, and the For part 2 and For part 3 lists. No code changed. Every code has a rule and the core validates after every change (`new`, `open`, `close`, `apply`, undo, redo, `import.apply`, `layout.auto`); no test names EX-12.
- Left: part 2 (message wording as the preview, table ids in `object_ids` so relationship and missing reference issues locate and badge a table, two missing references, alias-aware type mismatch, twelve unit tests), then part 3 (panel order by table, export dialog after Q1, e2e, CHANGELOG, ready).
- Decisions: D4 to D6 added by the adviser after part 1 (Q1, Q2, part 2 on Opus). Part 2's list includes small rule design (which table each relationship issue names, item 3 of For part 2), which the adviser may want on Opus (D2 allows it).
- Files: `coverage.md`, this README.
- Open questions: Q1 (the export dialog's issue count: the preview has none, so add it to the shared dialog with the owner's approval, or reword EX-12.3; blocks part 3 item 1 only). Q2 (the preview's three extra warnings and four one-click fixes: suggested as a task of its own; parts 2 and 3 do not depend on it).
