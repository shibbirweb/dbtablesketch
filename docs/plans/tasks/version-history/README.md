# version-history Version history (#153)

A user tags the saved diagram as a named version, sees the versions in the right panel's History tab, opens one read-only and restores one. It covers NV-04.1 to NV-04.3 in `docs/plans/acceptance/01-canvas-editor.md` and VH-01.1, VH-01.2, VH-01.4, VH-02.1, VH-02.3, VH-02.4, VH-03 and VH-04 in `docs/plans/acceptance/02-diagrams-and-storage.md`.

The storage is built (`archive/version-storage/`): the port `VersionStorage` with a browser and a server adapter, and the server's API. Nothing in the app uses it yet. Comparing versions (VH-05, VH-08) is a task of its own after this one.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue version-history part N from docs/plans/tasks/version-history/README.md.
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
| Worktree | `worktrees/version-history` | 2026-12-23 |
| Branch | `feat/version-history` from `origin/develop` at `bfe13102`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#153] summary` | 2026-12-23 |
| Pull request | #950 (draft; part 6 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #153 (VH-01), with VH-02, VH-03, VH-04 and NV-04; part sub-issues #944 to #949 (label `part`) | 2026-12-23 |
| Criteria | NV-04.1 to NV-04.3, VH-01.1, VH-01.2, VH-01.4, VH-02.1, VH-02.3, VH-02.4, VH-03.1 to VH-03.3, VH-04.1 to VH-04.4 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/version-history`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in another worktree, on the DBML import (`crates/dbtablesketch-core/src/import/`, the import dialog and the import workers): change none of those files. The laptop has 8 GB of memory: one `cargo` command at a time.
- A screen is one component that both pages render: the design preview (`/d/online-shop`) with data of its own, the real editor with the storage. It is drawn first in the design preview (part 2), and the real editor then matches it.
- Budgets (gzip), never raised: first load 210,000 with about 3,000 left; `core.wasm` 400,000 with about 2,500 left once the DBML import is merged. So the History tab's content, its dialogs and the version classes are loaded with `import()` when they are first needed and are part of `app-prefetch.ts`'s idle prefetch, so they work offline (PG-10.2). Write the sizes in Handoff after every part.
- What does not work yet is not shown: no menu item or button for Compare with current (D3).
- New end-to-end tests go in files of their own: `apps/web/tests/e2e/version-*.spec.ts` (static build) and `apps/web/tests/server/version-*.spec.ts` (server build). Never run Playwright locally.
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/version-history/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-issues-and-history-tabs.md` | opus | #944 | The right panel with its two tabs on both pages, remembered, opened from the menu and the palette (NV-04.1 to NV-04.3) |
| 2 | `part-02-the-screens-in-the-design-preview.md` | opus | #945 | Tag a version, the list with its menu, Delete version and the Restore question as shared components, working on the design preview's own versions |
| 3 | `part-03-tag-and-list-versions.md` | opus | #946 | The same screens on the real editor over `VersionStorage`, on both builds (VH-01.1, VH-01.2, VH-01.4, VH-02.1, VH-02.3, VH-02.4) |
| 4 | `part-04-replace-the-document-in-the-core.md` | opus | #947 | The operation `document.replace` in both cores: one undo step, older formats upgraded (VH-04.2, VH-04.4) |
| 5 | `part-05-the-page-of-a-version.md` | opus | #948 | `/d/<id>/versions/<version id>`, read-only, with its bar (VH-03.1 to VH-03.3) |
| 6 | `part-06-restore-a-version.md` | opus | #949 | Restore from the list and from the version's page, saved at once; CHANGELOG and the pull request ready (VH-04.1, VH-04.3, VH-04.4) |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Issues and History tabs (2026-12-23)
- [x] Part 2 The screens in the design preview (2026-12-23)
- [x] Part 3 Tag and list versions (2026-12-23)
- [x] Part 4 Replace the document in the core (2026-12-23)
- [x] Part 5 The page of a version (2026-12-23)
- [ ] Part 6 Restore a version

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/version-history`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser, the owner may change what the screens look like): the design preview gets the screens first, and the real editor follows in the same task without waiting for the owner's look. Reason: the owner's standing "never wait"; the preview stays the place to look at them.
- D3 (2026-12-23, adviser): Compare with current is left out of the version's menu and of its page's bar until VH-05 is built, so VH-02.3 and VH-03.1 are ticked with it. Reason: the app shows only what works.
- D4 (2026-12-23, adviser): restoring is an operation of the core, `document.replace` with the version's text, sent through `apply`. Reason: undo, redo, labels, events and the read-only refusal then work as for every other edit, and the reader already upgrades older formats.
- D5 (2026-12-23, adviser): Restore on a version's page goes to the editor, `/d/<id>?restore=<version id>`, which asks the question there. Reason: only the editor holds the open document, its lock and its save.
- D6 (2026-12-23, adviser): the design preview's Open preview opens `/d/online-shop/versions/<version id>`, which shows the sample as it ships under the version's bar. Reason: the preview saves nothing, and the bar is what the owner looks at.
- D7 (2026-12-23, part 2): the version Restore tags first is named "Before restoring <name>" cut to 100 characters with "..." (`beforeRestoringName`). Reason: a name may have 100 characters itself, and a longer one is refused by both storages.
- D8 (2026-12-23, part 2): `apps/web/vite.config.ts` keeps the button, dialog, menu and tooltip of `packages/ui` in one chunk, `start-page-controls`. Reason: the new `import()` parts cut the shared chunks into smaller ones, which took the first load to 210,078 of 210,000 with the same code; one chunk makes it 204,339.
- D9 (2026-12-23, part 2): component tests render to HTML with `render` from `svelte/server` in Vitest, without a new dependency; what needs a browser (focus, keys, dialogs) is tested on the preview with Playwright. Reason: the app had no component test setup, and menus and dialogs give no HTML outside a browser.
- D10 (2026-12-23, part 3): Save as opens over a Tag a version that waits, as Replace opens over Save as: Escape closes the upper dialog alone and focus goes back to Tag. Saved, the version is tagged; cancelled, Tag a version says the diagram is not saved yet and keeps the name and note. The questions of a changed file and of a revision conflict open over it too, but it does not wait for them: it says why nothing was tagged, and the user presses Tag again after the answer. Reason: the name and note are never typed twice, and those answers may replace the open diagram.
- D11 (2026-12-23, part 3): a linked file that could not be written does not stop tagging, since browser storage has the diagram and the version is a copy of that; the toast of Save tells about the file. Reason: PG-09.6 counts it as saved in the browser.
- D12 (2026-12-23, part 3): the History tab reads the list each time it is shown, and deleting a version that is already gone counts as deleted. Reason: another browser may have changed the versions on the server.
- D13 (2026-12-23, part 4): `changed.index` lists its entries in the order of `index.get` (groups, tables, notes, each in the diagram's order), not in the order they were touched. Reason: a replacement and its undo can put objects that stay in another order, and the editor's index has to follow; it also made `core.wasm` smaller.
- D14 (2026-12-23, part 4): VH-04.4's older versions are tested with the shipped upgrade steps on the fixtures of versions 1 to 5, not with a test's own steps. Reason: they are real files of real versions, and the operation then needs no opening for tests.
- D15 (2026-12-23, part 5): a canvas that is only looked at (`CanvasState.isViewOnly`) leaves out what edits, where a read-only editor shows it disabled: the add toolbar, undo and redo, right-click menus, a line's popup, the chevrons and the connection dots. Its commands are `createCanvasViewCommands`, which the editor registers too. Reason: VH-03.1's shared view has pan, zoom, fit, the minimap and selection only.
- D16 (2026-12-23, part 5): a version's page writes nothing to browser storage, not even its view or layout: it starts with the remembered layout and always fits the diagram. Reason: VH-03.2.
- D17 (2026-12-23, part 5): a missing version has its own words on the editor's not found page, "This version is not in this browser" (or "on this server"). Reason: its diagram may well be there.
- D18 (2026-12-23, part 5): the design preview's two shipped versions have fixed ids, `first-draft` and `reviewed-with-the-team`, and pages; a version tagged in the preview has none and shows the not found page. Reason: the preview stores nothing, so a new tab cannot know it.

## Handoff

- Done: parts 1 to 5. Part 4: `document.replace { json }` in both cores (`operations/document_operations.rs`, `ts-core/operations/document-operations.ts`), one undo step, the open diagram's id kept. A version of a newer app fails with `unsupported` and "This version was tagged by a newer app."; an unreadable one with the failure `open` gives.
- The real editor tags, lists and deletes versions on both builds: `VersionHistoryState` over `AppStorage.versions()`, which loads `BrowserVersions` or `ServerVersions` once. Tagging saves first (`saveBeforeTagging`, `DiagramStorageController.saveForVersion`), and a save that fails tags nothing. Its criteria are VH-01.1, VH-01.2, VH-01.4, VH-02.1 and VH-02.3's deletion.
- CI: 58 of the 59 check runs on `f8289fdc` (part 5's code) passed, every e2e shard, the server e2e, performance and CodeQL among them. The 59th, `rust (macos-latest)`, was still queued without a runner, so `passed`, which waits for it, had not run. Part 5 changed no Rust.
- Checked by the adviser on 2026-12-23: on `d4dbda2f` 58 checks passed and none failed; `rust (macos-latest)` waited for a Mac.
- Left: part 6.
- The wiring in `diagram-editor.svelte`: `openVersionHistory()` loads the state, `openVersionDialog(dialog)` opens a dialog, `changeVersions(change, doneMessage)` runs a change and closes the dialog once it worked. `versionsReadOnlyReason()` is null when the diagram can be changed. The dialogs are rendered outside the editor's `ready` block, so Tag a version keeps its fields while Reload opens the saved diagram again.
- `onTag` and `onDelete` of `version-dialogs.svelte` resolve to why it did not work, which the dialog says, or to null. `HistoryPanel` takes `readOnlyReason` in place of `canTag`; it disables Tag a version, Restore and Delete version.
- The Tag a version and Restore dialogs are drawn in the page (`portalProps={{ disabled: true }}`), so Save as and the save's questions open over them: portals stack in the order their components were made, and version history's are made last.
- Part 5: the route `/d/[id]/versions/[versionId]` renders `version-page.svelte` (a core session of its own, closed with the page) with `version-bar.svelte` above `shell/read-only-canvas.svelte`, which takes an opened session and is what the shared view (SH-01.5) can use. `shell/editor-state-page.svelte` is the loading, not found and failed page of the editor and of a version. Open preview is `openVersionPage` in `version-addresses.ts`.
- For part 6: the bar's Restore already links to `restoreVersionAddress(...)`, `/d/<id>?restore=<version id>` (`restoreSearchParameter`), in the same tab; the editor does not read it yet. While the first tab has the diagram open, that editor is read-only by the tab lock, so the question has to say so or wait for Edit here. `session.isReadOnly` after opening a version is how a newer one is known, with the text `editorMessages.versionHistory.newerVersion`.
- For part 6: `deleteVersion` in `tests/e2e/version-pages.ts` expects Open preview and Delete version as the only menu items: add Restore.
- What the editor keeps follows a replacement (`state/document-replacement.svelte.test.ts`): `DiagramIndex` takes the change as the whole index when it names every object, and `RenderCache` asks for the rectangle again when a changed object it holds was not sent.
- For part 6: `session.apply("Restore version", [{ op: "document.replace", json }])` with the version's text, whatever diagram id is in it. Everything else comes from the version, `meta.created_at` too; `meta.updated_at` and `meta.app_version` are stamped as by every edit. Set `dialectActions.switchReport` to null after it: the Issues panel would go on listing an earlier dialect switch when the version has the same dialect.
- For part 6: give the real `HistoryPanel` and `version-dialogs.svelte` their `onRestore` (optional in both; without it the Restore question is not on the page). The Restore question has no place for a problem yet: do as Delete version does. The question gives `isCurrentTaggedFirst`; use `beforeRestoringName` for the name (D7) and `VersionHistoryState.tag`, which saves first. Restore cannot be disabled for one version of a newer app yet (VH-04.4). CHANGELOG has a line for Tag a version and the History tab: extend it.
- Tests: `version-page.spec.ts` and `version-tagging.spec.ts` in `tests/e2e/` and `tests/server/`, with their steps in `tests/e2e/version-pages.ts`; `crates/dbtablesketch-core/tests/document_replace.rs` and the conformance checks `document-checks.ts` (VH-04.2, VH-04.4); Vitest in `features/version-history/`, `load-version-storage.test.ts` and the VH-01.2 tests of `diagram-storage-controller.svelte.test.ts`.
- Sizes (gzip): first load 206,298 of 210,000 (the version's page is not in it); total 527,562 of 580,000; `core.wasm` 395,499 of 400,000 (396,041 before, so the DBML import still has its room); `import.wasm` 817,204 of 820,000. Never run `bun test ./scripts` while a build is being measured: its tests write the same `build` folder.
- This worktree has its WebAssembly modules built (`apps/web/src/lib/core/wasm-modules/`, ignored by git); build them again only after a Rust change.
- A version's row is named by a hidden sentence, not an `aria-label`: axe's `label-content-name-mismatch` runs here and refuses a label that leaves out visible text.
- Decisions: D1 to D18.
- Files: `apps/web/src/lib/features/version-history/`, `apps/web/src/lib/storage/load-version-storage.ts` and `storage-context.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`.
- Open questions: none.
