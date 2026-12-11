# preview-warnings The design preview's extra warnings, their one-click fixes and the link suggestion (#615)

Builds on the real editor what the design preview (`/d/online-shop`) already shows about likely schema mistakes: three more warnings from the core (a `<name>_id` column with no relationship, a foreign key column without an index, a one-to-one relationship whose `from` column is not unique), the preview's one-click fixes in the Issues panel (Add an id primary key, Link to `<table>.<column>`, Add an index, Make it unique), and the preview's "Link to `<table>.<column>`?" suggestion under such a column in the Tables list. The preview's rules are in `apps/web/src/lib/features/design-preview/preview-issues.ts` (`suggestedLinkTarget`, `diagramIssues`); the real editor's issues come from the TypeScript core (`apps/web/src/lib/core/ts-core/validation/`), so the rules go there, behind the protocol, and the UI reads them (AGENTS.md: UI code never touches the model directly).

The work is split into 4 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue preview-warnings part N from docs/plans/tasks/preview-warnings/README.md.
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
| Worktree | `worktrees/preview-warnings` (the only feature worktree) | 2026-12-12 |
| Branch | `feat/preview-warnings` from `origin/develop` at `02123f3`; every part pulls it first | 2026-12-12 |
| Commits | `<type>:[#615] summary` | 2026-12-12 |
| Pull request | #630 (draft; part 4 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #615 (the feature issue, widened to the three warnings and the fixes, D2); part sub-issues #626 to #629 (label `part`) under #615, in the Parts table | 2026-12-12 |
| Criteria | EX-12.4 and EX-12.5 in `docs/plans/acceptance/03-import-export.md`, RL-01.3 in `docs/plans/acceptance/01-canvas-editor.md` (added by this plan's first commit, D3); the parity rules in `docs/plans/11-ui-architecture.md`, Design preview parity; the issue codes in `docs/plans/09-core-interface.md` and `docs/plans/06-data-model.md`, Validation | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/preview-warnings`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke; read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`, 29 runs) before writing that CI is green.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview is the reference: the real editor shows the same warnings with the same messages, the same fixes with the same labels, and the same suggestion, look and behavior; behavior tests run the same steps on both pages (the shared `sides` loop of the canvas behavior tests). Never change the preview. Where the real model cannot do what the preview does, record a question with a recommended option for the adviser.
- The rules live in the core (`apps/web/src/lib/core/ts-core/validation/`, one rule per code in the registry, never a growing `match`); the UI reads the issues the core pushes and applies fixes through existing protocol operations as one undoable change each.
- Never raise anything in `performance-budgets.json`; never run Playwright or the performance suite locally (CI runs them). RL-09.2 is a known near-flake: re-run it once.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `findings.md` | part 1 writes, parts 2 to 4 add rows | What the preview shows and what the real editor does for each warning, fix and the suggestion: `| ID | What | Preview (file, line, message or label) | Real (file, line) | Planned in | Result |`, then the tests and comparisons each part added, and questions |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-core-warnings.md` | opus | #626 | The core reports the three warnings with the preview's messages (EX-12.4), the unlinked column's target in the issue (D4), the docs and the conformance checks; `findings.md` with the preview's fixes and suggestion for parts 2 and 3 |
| 2 | `part-02-issue-fixes.md` | opus | #627 | The Issues panel's one-click fixes on the real editor, each one undoable change (EX-12.5), tested on both pages |
| 3 | `part-03-link-suggestion.md` | opus | #628 | The "Link to ...?" suggestion under a column in the Tables list (RL-01.3), tested on both pages, with a pixel comparison |
| 4 | `part-04-parity-and-ready.md` | opus | #629 | The issue badges and Issues panel compared with the preview on both samples, the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order.

## Status

- [x] Plan drafted 2026-12-12.
- [ ] Part 1 Core warnings (D5 round 1: the lean issue badge pushed, CI measuring)
- [ ] Part 2 Issue fixes
- [ ] Part 3 Link suggestion
- [ ] Part 4 Parity and ready

## Decisions

- D1 (2026-12-12): every part commits and pushes to `feat/preview-warnings`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes; all parts on Opus (preview parity and core rules). Reason: delivery mode with sync and the owner's standing merge-on-green permission; the owner's model rule (2026-12-05).
- D2 (2026-12-12, adviser): #615 (the link suggestion) and PROGRESS.md Next up item 2 (the three extra warnings and the fixes, archived `schema-issues` D5) are one task. Reason: the suggestion and the `_id` warning are the same rule in the preview (`suggestedLinkTarget`), so the core's issue feeds both.
- D3 (2026-12-12, adviser, the owner may change it): the criteria EX-12.4, EX-12.5 and RL-01.3 are written from the preview by the adviser in this plan's first commit. Reason: a feature is complete only when every criterion has a test; the preview is the reference.
- D4 (2026-12-12, adviser, the owner may change it): the codes are `id_column_without_relationship`, `foreign_key_without_index` and `one_to_one_not_unique`; the first one's issue carries `suggested_link: { table_id, column_id }` (an optional field on the protocol's `Issue`, set only for that code), which the Issues panel's fix and the Tables list's suggestion read. Reason: the target is the core's rule, not the UI's; an optional field keeps every other issue as it is.
- D5 (2026-12-12, adviser, Q3, option (b); the owner may change it): the generated speed diagrams and the 1 MB SQL stay as they are, since a real PostgreSQL dump often has no index on its foreign keys, so a badge on most tables is a real case the budgets must hold for; `performance-budgets.json` and the fixtures never change. Part 1 makes the cost small: the issue badge drawn as the design preview draws it at every level, with the fewest elements and no whitespace text nodes (as steady-pan-speed D4 did for the collapsed card), its pixels and the parity shards kept; the import's growth with 672 issues found by measurement and removed; each change measured on CI from the performance job's lines, one that does not help reverted, each recorded in `findings.md` with its commit and run id. If two rounds of measured fixes still miss a budget, part 1 stops blocked with the numbers.
- D6 (2026-12-12, adviser, Q1): "Add an id primary key" adds a `uuid` column on every dialect, as the design preview does. Reason: the preview wins (CV-19); a dialect-aware type would change the preview, which needs the owner.

## Handoff

- Done (part 1, blocked at Steps 3, CI): the three rules in `apps/web/src/lib/core/ts-core/validation/warning-rules.ts` (`idColumnWithoutRelationship`, `foreignKeyWithoutIndex`, `oneToOneNotUnique`, registered after `enum_without_values`) with the preview's messages and object ids; `SuggestedLink` and `Issue.suggested_link?` in `packages/core-protocol/src/events.ts`; 13 Vitest tests named EX-12.4 in `validation/preview-warnings.test.ts` (both samples give exactly the preview's messages for the three codes); the conformance check "EX-12.4 validate warns about ..." in `packages/core-protocol/conformance/checks/validation-checks.ts` (passes on the TypeScript core, blog fixture unchanged); the codes in `docs/plans/06-data-model.md` (Validation) and `docs/plans/09-core-interface.md` (the `issues` event row and Issue codes); `findings.md` with W1 to W3, X1 to X4, S1, For part 2, For part 3, Q1 to Q3. Commits `83bf33b`, `ad829d3`. Local: web Vitest 696 passed, core-protocol 9 passed, `bun run check` and no-em-dash clean.
- Fixed while doing it: the preview's key type counts every column of a composite primary key as primary (`keyTypeOf`, `preview-objects.ts` 109) and a one-column unique index as unique, so the rules read keys that way (`isPrimaryKeyColumn`, `isUniqueColumn`); otherwise the blog listed post_media.media_id and post_tags.tag_id and the shop supplier_warehouses.supplier_id, which the preview does not. This answers the part file's question on a unique index for one-to-one (Q2).
- CI on `ad829d3`: 29 check runs, 26 success, `acceptance` skipped, `performance` and `passed` failed. Every e2e shard (app 1 to 3, parity 1 and 2) passes, so no e2e expectation changed. The performance failure is this part's: see Q3 in `findings.md` (PF-01.4, PF-01.5 at 2,000 tables and PF-03.1, from about 2,000 and 672 new `foreign_key_without_index` badges on the generated diagrams). Nothing was changed for it yet; budgets untouched. The handoff commit after `ad829d3` is docs only, so its performance job runs no tests: read `ad829d3`'s.
- Left: Q3's answer, then the fix it picks, CI green on the head commit, tick part 1. Then parts 2 to 4.
- Decisions: D1 to D4 (no new one).
- Files: the above, `findings.md`.
- Open questions: Q3 (blocks part 1; recommended (a)); Q1 (for part 2, recommended: follow the preview's `uuid`).
