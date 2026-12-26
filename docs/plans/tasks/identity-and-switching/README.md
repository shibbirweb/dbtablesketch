# identity-and-switching Identity columns and switching diagrams (#37)

A wider margin for typing in large code (#1079), then two small features that finish the canvas editor's Phase 2: SQL Server's identity columns with their seed and increment, and going from one diagram to another without the list between. It covers CO-07 and NV-08 in `docs/plans/acceptance/01-canvas-editor.md`.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue identity-and-switching part N from docs/plans/tasks/identity-and-switching/README.md.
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
| Worktree | `worktrees/identity-and-switching` | 2026-12-26 |
| Branch | `feat/identity-and-switching` from `origin/develop` at `5ea8d632`; each part pulls it first | 2026-12-26 |
| Commits | `<type>:[#37] summary` | 2026-12-26 |
| Pull request | #1086 (draft; part 4 marks it ready) | 2026-12-26 |
| CI | every part | 2026-12-26 |
| Issues | #37 (CO-07), with #101 (NV-08, whose issue still has the name of its Later line) and #1079; part sub-issues #1082 to #1085 (label `part`) | 2026-12-26 |
| Criteria | CO-07.1 to CO-07.6, NV-08.1 to NV-08.4, and CM-03.6 kept (tests name them; the adviser ticks them at the fold) | 2026-12-26 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/identity-and-switching`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#37] merge develop into feat/identity-and-switching"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/identity-and-switching/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- `core.wasm` has about 1,900 bytes left of 452,000: write each module's size in Handoff when Rust changed.
- Both cores give the same answers: a rule or an operation changes in Rust and in TypeScript with the shared fixtures.
- The design preview gets each control as the real editor does, from shared components, and behavior tests run the same steps on both pages. Diagrams of other dialects look as before.
- Code mode is on `develop`: a change of an identity column has to reach the DBML text as its other settings do, and what DBML cannot say is kept by id (D32 of `docs/plans/archive/dbml-parser/README.md`).
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-typing-margin.md` | opus | #1082 | CM-03.6 passes well below its limit (#1079) |
| 2 | `part-02-identity-in-the-core.md` | opus | #1083 | The rules, import, export and a change of dialect (CO-07.4 to CO-07.6) |
| 3 | `part-03-identity-on-both-pages.md` | opus | #1084 | The Identity control, its fields and the badge (CO-07.1 to CO-07.3) |
| 4 | `part-04-switching-diagrams.md` | opus | #1085 | File > Switch diagram and the palette's Diagrams, and the pull request ready (NV-08) |

## Status

- [x] Plan drafted 2026-12-26.
- [x] Part 1 A margin for typing in large code
- [x] Part 2 Identity in the core
- [x] Part 3 Identity on both pages
- [x] Part 4 Switching diagrams

## Decisions

- D1 (2026-12-26, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/identity-and-switching`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-26, adviser): new controls go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-26, part 1): a recovery draft of 1 MB or more is stored by a worker whose script is inside the app's own (so it starts offline too); smaller ones, a hidden page and a browser that cannot start the worker store it on the page as before. Reason: the copy into IndexedDB was the long task, and small drafts cost nothing a person feels.
- D4 (2026-12-26, part 2): when one request sets both fields, `auto_increment` decides. Turning an identity on for a type that cannot count is refused, and so is `column.add` of a second identity; a new type that cannot count turns it off without a message. `table.add` and `objects.paste` refuse nothing, since imports go through them, and only fill in the missing field. Reason: CO-07.1 and CO-07.4, and what the primary key rule does with files that have two.
- D5 (2026-12-26, part 2): an identity whose type cannot count in the new dialect (a decimal on MySQL, MariaDB or PostgreSQL) stops counting and is listed, in place of an `auto_increment` those databases refuse; so does `auto_increment` of a type that cannot be an identity (a float) on the way to SQL Server. Reason: CO-07.6 speaks of columns the other database can count in.
- D6 (2026-12-26, part 2): SQL Server's catalog types have both `auto_increment` and `identity` in `supports`, since the column has both fields. Reason: today's control keeps working until part 3 reads `identity`.
- D7 (2026-12-26, part 3): the design preview's dialect menu gains SQL Server, with its types and conversions, checked against the core for every type it lists; MariaDB and SQLite stay out. Reason: the preview had no SQL Server diagram, so neither the control nor CO-07.6 could be shown there, and the plan asks for both (D2).
- D8 (2026-12-26, part 3): the seed and increment fields are saved together, on Enter or when they are left; Escape keeps what there was, and a refused text stays with its reason. Numbers beyond what the file's JSON numbers keep exactly (2^53) are refused as not whole. Reason: the check fields work the same way, and one undo step needs both.
- D9 (2026-12-26, part 4): the palette's Diagrams group comes last and only once something is typed, as its columns do; the submenu and the group both show the dialect and when a diagram was saved (the preview's samples have no time). Reason: an empty search lists what the open diagram offers, and the time tells two diagrams with one name apart.

## Handoff

- Done: all four parts. Of the check runs of `6cdfcabc`, the commit part 4 began from, only `e2e (app 3/6)` failed (with `passed`): CO-07.2 at 360 px clicked a control the open right panel covers. Its test closes that panel first (a commit of its own); every other new test of part 3 passed.
- Left: the adviser's check, the merge and the fold.
- CI: part 4 waits for every check on its head commit, and marks #1086 ready only when all have passed; a draft #1086 means they had not.
- On `83108503` two end-to-end shards failed. `e2e (app 4/6)`: the export submenu's keyboard test counted the File menu's items, and Switch diagram is one more (fixed). `e2e (app 1/6)`: GR-05.1 on the real page (line 3336) failed twice; the trace shows the click on Delete group reaching the empty canvas while the toolbar's place jumped by 49 px, so no request went to the core. No code of this task is near it, and it passed on `6cdfcabc`; the next push ran it again on the same app code.
- What part 4 made:
  1. `features/diagrams/diagram-switch.ts`: `DiagramSwitch` (`readOthers`, `open`, `openList`), which each editor makes: the real one from its place's storage, the preview from its samples. Opening only calls `goto`, so `beforeNavigate` alone decides on saving, asking and Cancel.
  2. `features/shell/switch-diagram-submenu.svelte`, under Open in the File menu: the list is read each time the submenu opens, not with the File menu. No other diagram, or a list that cannot be read, says so above All diagrams. The menu bar has it only where a page gives `diagramSwitch`.
  3. The palette's Diagrams group (D9): read once per opening; without a list it goes on without the group.
- Tests: `switch-diagram.spec.ts` (preview and static build), `diagrams-switching.spec.ts` (server build and `/draw`), shared steps in `switch-diagram-pages.ts`, `diagram-switch.test.ts`.
- Sizes on this laptop, gzip level 9: all JavaScript 829,173 of 830,000, code editor 136,272 of 150,000; no budget was raised, and about 800 bytes are left for the next task. Rust did not change.
- Checked locally: every vitest of the app (3,141 passed), the built app's sizes and `bun run check`.
- For the owner to look at: the preview's dialect menu has SQL Server (D7), and its File menu has Switch diagram.
- Decisions: D1 to D9.
- Files: those above, `menu-bar.svelte`, `editor-top-bar.svelte`, `diagram-editor.svelte`, `preview-editor.svelte`, both `command-palette.svelte`, `en.ts`, `columns-identity.spec.ts`, `CHANGELOG.md`.
- Open questions: none.
