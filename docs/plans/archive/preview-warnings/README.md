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
- [x] Part 1 Core warnings
- [x] Part 2 Issue fixes
- [x] Part 3 Link suggestion
- [x] Part 4 Parity and ready

## Decisions

- D1 (2026-12-12): every part commits and pushes to `feat/preview-warnings`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes; all parts on Opus (preview parity and core rules). Reason: delivery mode with sync and the owner's standing merge-on-green permission; the owner's model rule (2026-12-05).
- D2 (2026-12-12, adviser): #615 (the link suggestion) and PROGRESS.md Next up item 2 (the three extra warnings and the fixes, archived `schema-issues` D5) are one task. Reason: the suggestion and the `_id` warning are the same rule in the preview (`suggestedLinkTarget`), so the core's issue feeds both.
- D3 (2026-12-12, adviser, the owner may change it): the criteria EX-12.4, EX-12.5 and RL-01.3 are written from the preview by the adviser in this plan's first commit. Reason: a feature is complete only when every criterion has a test; the preview is the reference.
- D4 (2026-12-12, adviser, the owner may change it): the codes are `id_column_without_relationship`, `foreign_key_without_index` and `one_to_one_not_unique`; the first one's issue carries `suggested_link: { table_id, column_id }` (an optional field on the protocol's `Issue`, set only for that code), which the Issues panel's fix and the Tables list's suggestion read. Reason: the target is the core's rule, not the UI's; an optional field keeps every other issue as it is.
- D5 (2026-12-12, adviser, Q3, option (b); the owner may change it): the generated speed diagrams and the 1 MB SQL stay as they are, since a real PostgreSQL dump often has no index on its foreign keys, so a badge on most tables is a real case the budgets must hold for; `performance-budgets.json` and the fixtures never change. Part 1 makes the cost small: the issue badge drawn as the design preview draws it at every level, with the fewest elements and no whitespace text nodes (as steady-pan-speed D4 did for the collapsed card), its pixels and the parity shards kept; the import's growth with 672 issues found by measurement and removed; each change measured on CI from the performance job's lines, one that does not help reverted, each recorded in `findings.md` with its commit and run id. If two rounds of measured fixes still miss a budget, part 1 stops blocked with the numbers.
- D6 (2026-12-12, adviser, Q1): "Add an id primary key" adds a `uuid` column on every dialect, as the design preview does. Reason: the preview wins (CV-19); a dialect-aware type would change the preview, which needs the owner.
- D7 (2026-12-12, part 2): the Issues panel's "Link to" fix links without selecting the new line, so no popup opens, as the design preview's fix (`linkColumns`, which selects nothing); `RelationshipActions.link` takes `isSelected = true` and the fix passes false. The fixes are offered only while the diagram can be edited (`isEditable`). Reason: the preview wins (CV-19); a fix button that does nothing on a read-only diagram would mislead.
- D8 (2026-12-12, part 4, Q4; the owner may change it): the comparisons show every issue badge except the online shop's `products` badge, hidden on both pages, and compare the Issues panel entry by entry (the eight online shop and four blog entries both pages list), not as one picture. Reason: on the unchanged samples the real core also warns that products.category_id is not nullable while its line is optional (`optional_mismatch`, EX-12.1), which the design preview has no rule for; changing the preview or dropping a core rule needs the owner. The image export comparison hides the preview's badges, since the exported image draws none.

## Handoff

- Done: part 4, so every part. `apps/web/tests/e2e/design-parity-pages.ts` no longer hides every `[data-issue-badge]`, only `badgesCountedByOnePageOnly` (the online shop's products, D8, Q4), so every table comparison on both samples includes the badges; CV-23.1 (`design-parity.spec.ts`) shows users' badge without a forced style; `design-parity-image-export.spec.ts` hides the preview's badges (the exported image draws none); new `design-parity-issues-panel.spec.ts` (4 tests `EX-12.4 and CV-19.4 ...`, both samples, light and dark, entry by entry with the fix buttons); CHANGELOG line under Unreleased, Added. On `5439134` all 29 check runs passed (both parity shards, 56 passed each) and the `performance` job passed three runs (jobs 150327399265, 150334217727, 150338457955), every scenario on its first attempt, no long task (findings "Three runs"). This commit (Status, Handoff, findings) runs CI once more; the pull request description is `~/prefetch/dbtablesketch/preview-warnings/pr-body.md`, and #630 is marked ready once that run is green.
- Left: the adviser's checks and merge, the fold, and Q4 for the owner.
- Decisions: D8 (the products badge left out and the Issues panel compared entry by entry, Q4).
- Files: the above; `findings.md` Tests and comparisons (part 4), Three runs (part 4), Q4. `performance-budgets.json` and `canvas-diagrams.ts` unchanged against `origin/develop` (D5).
- Open questions: Q4 (should the design preview also warn about an optional relationship whose column is not nullable, as the core does under EX-12.1? Recommended: the owner decides; until then only the products badge is left out of the comparisons).
