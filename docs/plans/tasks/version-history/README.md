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
- [ ] Part 3 Tag and list versions
- [ ] Part 4 Replace the document in the core
- [ ] Part 5 The page of a version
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

## Handoff

- Done: parts 1 and 2. On the design preview File > Tag a version, the palette and the History tab open Tag a version; the tab lists the versions with a menu (Open preview, Restore, Delete version), and Restore and Delete version ask first. The preview starts with two versions, "Reviewed with the team" and "First draft" (without groups and notes), in memory (`preview-versions.svelte.ts`).
- Checked by the adviser on 2026-12-23: every check on `f6badb40` passed.
- Left: parts 3 to 6.
- For part 3: the real editor still renders `<HistoryPanel />` without props and shows only "No versions yet.". Give it `versions`, `isLoading`, `problem`, `canTag` and `onTag`, `onOpenPreview`, `onRestore`, `onDelete`; a button or menu item whose callback is missing is not shown, so leave out what does not work yet. Render `version-dialogs.svelte` beside the editor's other dialogs through `loadVersionDialogs()` once a dialog is first opened, as `preview-editor.svelte` does (`areVersionDialogsNeeded`, `openVersionDialog`): it takes `openDialog` (`VersionDialog` in `version-dialog.ts`), `onClose` and `onTag`, `onRestore`, `onDelete`, which return promises. A dialog is busy and cannot be closed until its promise settles, and it stays open until the editor sets `openDialog` to null, so a failure can keep it open. Register `file.tagVersion` in `editor-commands.ts` (its label is `editorMessages.versionHistory.tagVersion`); the menu bar already has its place. When the real sample can have versions, `expectHistoryShown` in `right-panel-tabs.spec.ts` still expects none there.
- For part 5: Open preview on the design preview shows the "Not built yet" message; open `/d/online-shop/versions/<version id>` there (D6) and change the end of the VH-02.4 keys test in `version-history-preview.spec.ts`.
- For part 6: the restore question gives `isCurrentTaggedFirst`; use `beforeRestoringName` for the name (D7). Neither the row's menu nor the question can be disabled for a version of a newer app yet (VH-04.4).
- Tests: `version-history-preview.spec.ts`, a History test in `axe-every-screen.spec.ts`, and Vitest in `features/version-history/` and `design-preview/preview-versions.svelte.test.ts`.
- Sizes (gzip): first load 204,339 of 210,000 (D8); total 513,367 of 580,000; `core.wasm` 395,981 of 400,000 (no Rust change). Never run `bun test ./scripts` while a build is being measured: its tests write the same `build` folder.
- This worktree has its WebAssembly modules built (`apps/web/src/lib/core/wasm-modules/`, ignored by git); build them again only after a Rust change.
- A version's row is named by a hidden sentence, not an `aria-label`: axe's `label-content-name-mismatch` runs here and refuses a label that leaves out visible text.
- Decisions: D1 to D9.
- Files: `apps/web/src/lib/features/version-history/`, `apps/web/src/lib/features/design-preview/preview-versions.svelte.ts`, `preview-editor.svelte`, `apps/web/src/lib/i18n/editor-messages.ts` and `apps/web/vite.config.ts`.
- Open questions: none.
