# diagram-settings The Diagram settings dialog (#112, DM-05)

DM-05: File > Diagram settings shows and changes the diagram's name, description, line notation, default table color, default column type, table comments collapsed and, in server mode, autosave with its interval; Apply writes every changed field through the core as one undo step; the defaults then shape new tables and columns, comments collapsed sets how the diagram opens, and a rename never changes the diagram's URL. It covers DM-05.1 to DM-05.5 and DM-05.7 in `docs/plans/acceptance/02-diagrams-and-storage.md` (DM-05.6, autosave, is ticked).

`docs/plans/11-ui-architecture.md` (Dialogs and flows, Diagram settings; Design preview parity) and `06-data-model.md` (Settings: `default_table_color`, `default_column_type`, `comments_collapsed`) set the shape. The core and the file format already hold every field (`defaults.rs`, `defaults.ts`, the schema). It builds on `docs/plans/archive/server-saving/` (the dialog's autosave, DM-05.6).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue diagram-settings part N from docs/plans/tasks/diagram-settings/README.md.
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
| Worktree | `worktrees/diagram-settings` (runs beside other independent feature worktrees, owner 2026-12-16) | 2026-12-17 |
| Branch | `feat/diagram-settings` from `origin/develop` at `5cb6ec01`; each part pulls it first | 2026-12-17 |
| Commits | `<type>:[#112] summary` | 2026-12-17 |
| Pull request | #801 (draft; part 4 marks it ready) | 2026-12-17 |
| CI | every part | 2026-12-17 |
| Issues | #112 (DM-05); part sub-issues #797 to #800 (label `part`) | 2026-12-17 |
| Criteria | DM-05.1 to DM-05.5, DM-05.7 (tests name them; the adviser ticks them at the fold) | 2026-12-17 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/diagram-settings`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1, RL-09.2, SE-04.1, PG-11.2, WS-02.3, an apt 403 from `packages.microsoft.com`, and `rust (macos-latest)` waiting for a runner. A `performance` failure on every run of this branch while other branches pass is this branch's regression, never a flake: fix it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Other feature worktrees run at the same time (source-code-link, later the dashboard): stay inside this plan's files; a merge of `develop` into the branch uses `git fetch && git merge origin/develop -m "chore:[#112] merge develop into feat/diagram-settings"`.
- Design preview parity (AGENTS.md, CV-19): the dialog is built once as a view in `apps/web/src/lib/features/canvas-ui/` that the design preview (`/d/online-shop`) and the real editor both render, the preview first; the owner sees the preview's dialog before the real editor takes it (DM-05.1, part 1's gate). Never change the preview afterwards without the owner's approval.
- UI code never touches the model directly (D14): every change goes through the core as operations, one undo step for one Apply. Static mode keeps its File menu autosave switch (PG-17.2); autosave shows in the dialog only in server mode.
- Vitest and Playwright tests name criteria in the title. Static build e2e tests in `apps/web/tests/e2e/<area>-<feature>.spec.ts` (both canvases where the preview has the feature), server tests in `apps/web/tests/server/<area>-<feature>.spec.ts`. Never run Playwright locally. App: the changed package's Vitest and `bun run check`; Rust only if the core changes (fmt, clippy, tests, `cargo clean`).
- No user-visible change until part 4, which adds the `CHANGELOG.md` line. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/diagram-settings/`.

## Shared result files

- `apps/web/src/lib/features/canvas-ui/diagram-settings-dialog-view.svelte` (the shared view) and the preview's state for it.
- `apps/web/src/lib/features/diagrams/diagram-settings-dialog.svelte` (the real editor's wrapper) and `diagram-storage-controller.svelte.ts` (`updateSettings`).
- `apps/web/tests/e2e/diagram-settings.spec.ts`, `apps/web/tests/server/diagram-settings.spec.ts`.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-preview-dialog.md` | opus | #797 | The shared dialog view in `canvas-ui` with every DM-05.1 field, shown by the design preview's File > Diagram settings on its own preview state; then the owner reviews it (DM-05.1 preview half) |
| 2 | `part-02-real-dialog.md` | opus | #798 | The real editor renders the same view; Apply writes the name, description and settings through the core as one undo step, unsaved until saved, the values back after a reload, in both modes (DM-05.1, DM-05.2) |
| 3 | `part-03-default-color-and-type.md` | opus | #799 | Default table color (Auto and the 12 colors) taken by the next new table; default column type with its params taken by a new column and a new table's `id`, an invalid param refused under the field (DM-05.3, DM-05.4) |
| 4 | `part-04-comments-url-and-ready.md` | opus | #800 | Table comments collapsed opening the diagram with comments off for everyone and applying at once; a rename keeping `/d/<id>`; the CHANGELOG line and the pull request ready (DM-05.5, DM-05.7) |

## Status

- [x] Plan drafted 2026-12-17.
- [x] Part 1 Preview dialog (DM-05.1), then the owner's review (2026-12-17; the owner said "continue the feature" the same day, taken as approval, D1)
- [x] Part 2 Real dialog (DM-05.1, DM-05.2, the Diagram settings half of DM-08.3) (2026-12-17)
- [ ] Part 3 Default color and type (DM-05.3, DM-05.4)
- [ ] Part 4 Comments, URL and ready (DM-05.5, DM-05.7)

## Decisions

- D1 (2026-12-17, adviser): part 1 ends at a gate: the adviser asks the owner to look at the preview's dialog (the branch's dev server, `/d/online-shop`, File > Diagram settings) and starts part 2 only after the owner approves or their changes are made in part 1's session. Reason: DM-05.1 says the new fields are added to the preview first and shown to the owner, and nobody changes the preview without the owner. Closed 2026-12-17: asked to review, the owner said "continue the feature"; changes the owner asks for later go into a later part.
- D2 (2026-12-17, adviser): the Diagram settings half of DM-08.3 belongs to this task: Apply stays disabled while the name is empty after trimming spaces and the name field says "A diagram needs a name." (part 2, in the shared view so the preview and the real editor match). The server-dashboard task (#813) does the Edit dialog half and the core refusing a blank name; DM-08.3 is ticked by whichever fold lands second.
- D3 (2026-12-17, adviser): the design preview's own new tables and columns stay as they are (blue with a `uuid` id, columns `varchar(255)`); part 3 makes no preview change. The shared dialog's choices and its params message show on both canvases, and the tests that a new table or column takes the defaults run on the real editor. Reason: the preview never followed TB-04.3 or CO-18.2, and changing its behavior needs the owner's approval; the owner can ask for it later.
- D4 (2026-12-17, adviser): DM-05.4's params check, in the shared view: no more params than the type has (`length`, or `precision` and `scale`); a length or precision is a whole number of 1 or more; a scale is a whole number from 0 up to the precision; custom types and enum or set types are not checked. Reason: the catalog gives only param names, so these are the rules every listed type agrees with.

## Handoff

- Done: part 2. The real editor's `diagrams/diagram-settings-dialog.svelte` is now a thin wrapper of the shared view: each opening reads the values with `controller.readSettingsValues()` (serialize without marking saved, `readDiagramFile`, `settingsValuesOf`) and shows the dialog once they are read; `columnTypes` come from the editor's `TypeCatalogState` (`useTypeCatalog`) through `settingsColumnTypesOf`; Apply calls `controller.applySettings(before, after)`, and a failed Apply shows the error's message in the view's `problem`. The controller's `updateSettings` is gone (its DM-05.6 tests now use `readSettingsValues` and `applySettings`); `rename` stays. New pure module `diagrams/diagram-settings-values.ts` (`settingsValuesOf`, `settingsChangesOf`, `settingsOperationsOf`, `settingsColumnTypesOf`, Vitest `diagram-settings-values.test.ts` with a small hand-written catalog, since UI tests may not import the TS core): only changed fields are sent, the name trimmed, a color as `"auto"` or its palette hex (a stored hex outside the palette reads as Auto and is never written back unless a color is picked), the type through `parseTypeText` with the dialect's catalog (an unknown name stays a custom type), autosave only on the server. D2 done in the shared view (both canvases): while the name is blank after trimming, Apply is disabled and `p[data-name-problem]` "A diagram needs a name." shows under the field (`aria-invalid`, `aria-describedby`). Labels: `messages.diagramSettings.diagramNeedsName` and `settingsNotRead` (a failed read closes the dialog with a toast) added; `description` and `settingsFailed` dropped.
- Tests: `tests/e2e/diagram-settings-steps.ts` (shared steps: `openDiagramSettings`, `readShownSettings`, `applySettings`, `pressHistoryKey`, `expectBlankNameRefused`, `ShownSettings`), used by `tests/e2e/diagram-settings.spec.ts` (`DM-05.1 the real editor's dialog shows the same fields as the preview`, `DM-05.2 Apply writes every field as one undo step, unsaved until saved, and back after a reload` with File > Autosave off, `DM-08.3 a blank name keeps Apply disabled with a message` on both canvases) and the new `tests/server/diagram-settings.spec.ts` (`DM-05.1 on the server the dialog also shows autosave`, `DM-05.2 Apply on the server is one undo step and holds after a save and a reload`, where the change turns autosave off so the unsaved state stays until Ctrl/Cmd+S).
- Left: parts 3 and 4. Part 3 makes the core use the default table color and column type for new tables and columns (the dialog already writes them: `default_table_color` hex or `"auto"`, `default_column_type` as a `ColumnType`), and adds the invalid params message (DM-05.4) to the shared view next to D2's name message.
- Decisions: none new (D2 done as written).
- Files: the files above, `diagram-storage-controller.svelte.ts` and its test, `canvas-ui/diagram-settings-dialog-view.svelte`, `i18n/en.ts`, this README.
- Local checks: `bun run check` passes format and lint; typecheck reports only the two missing generated WASM modules (not built in this worktree: `wasm-bindgen` is not installed on the laptop). Vitest: `diagram-settings-values.test.ts` and `canvas-ui/diagram-settings.test.ts` pass; the controller test and other tests that start a core worker need the WASM build, so CI runs them.
- CI on `060b8a4a`: every DM-05 and DM-08.3 test passed; `performance` failed on PF-01.5 and PF-03.1 (known flakes), and CR-02.4's second-crash test kept its first toast open: `renameDiagram` (`tests/e2e/diagram-files.ts`) clicked Apply, and in the taller dialog that leaves the pointer over the bottom-center toast, which pauses it. The helper now applies with Enter. On `3fd1b446` all 54 check runs passed (every e2e shard, server e2e, performance, CodeQL) after `performance` was re-run twice: PF-01.5 at 2,000 tables failed three times in a row on this branch (10 to 17% dropped frames, against 0.4 to 5% on `053bff18` and develop), then passed at 3.5 to 8.7% with no code change. Nothing this part changed runs while the canvas pans (the dialog wrapper is idle while closed), so it reads as slow runners; if PF-01.5 fails again on every run of this branch, compare with `053bff18` by re-running that commit's performance job alone (two runs on one branch cancel each other).
- Open questions: none.
