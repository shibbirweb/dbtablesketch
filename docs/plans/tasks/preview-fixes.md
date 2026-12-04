# Four small fixes the owner chose, mostly on the design preview

Issues: #395 (CO-21), #80 (SN), #89 (SE-05), #5 (CV-05).
Criteria: none new; each fix gets a behavior test named after the
criterion it belongs to (CO-21.1, SN-01.1, SE-05.3, CV-05.1).
Worktree: worktrees/preview-fixes.
Branch: fix/preview-fixes (one branch for every part).
Pull request: #434, `fix:[#89] four fixes the owner chose on the design
preview and both canvases` (a draft the adviser opened; the last part
marks it ready).
Commits: `fix:[#<issue of the fix>] summary`.

Rules for every part:
- The owner approved these preview changes on 2026-12-04 (answers to
  questions from earlier tasks). Change the design preview only as each
  fix says; nothing else on the preview.
- Behavior tests run the same steps on both pages, in small spec files of
  their own (`preview-fixes-<fix>.spec.ts` or a fitting feature file,
  never appended to `canvas-behavior.spec.ts`), helpers in
  `canvas-behavior-pages.ts`. Every test stands alone.
- Never run Playwright on the laptop. Run vitest and `bun run check`
  locally, commit and push, then wait for CI on the pull request above
  (`gh pr checks <n> --watch`) and fix what the part broke before ending.
- Temp files outside the repository go in
  `~/prefetch/dbtablesketch/preview-fixes/`, never in `/tmp`.

## Part 1: two preview-only bugs

Status: Done

Read: the column templates on the preview (`grep -n "template"
apps/web/src/lib/features/design-preview/preview-diagram.svelte.ts` and
`features/tables-panel/column-templates.ts`); the preview's note editing
(`grep -n -i "empty note\|noteEmpty" apps/web/src/lib/i18n/en.ts` and where
the preview's note view uses it, `canvas-ui/sticky-note.svelte`,
`canvas-ui/note-view.svelte`).
Do:
- Template ids: on the preview, renaming a table's id column and then
  adding the "id primary key" template must not create a second column
  with the same internal id (it breaks the preview's lists). Give template
  columns unique ids as the real editor does.
- Note Escape: on the preview, writing in a new, empty note and pressing
  Escape right away must show the saved text, as clicking away does and as
  the real canvas does (today it shows "Empty note, double-click to
  write").
Tests: a CO-21.1 test on both pages (rename id, add the id template, both
columns listed with distinct rows); an SN-01.1 test on both pages (new
note, type, Escape, the text shows); vitest.
Done when: both tests pass on both pages in CI.

## Part 2: Escape while a menu opens, Shift+1 after the reset dialog, and the pull request

Status: Done

Read: `isInMenuOrDialog` in `features/shell/diagram-editor.svelte` and
`design-preview/preview-editor.svelte`, `commands/shortcuts.ts`; the
reset dialog (`canvas-ui/reset-positions-dialog-view.svelte`) and how the
preview opens it from the canvas `...` menu.
Do:
- Menu Escape (both canvases): an Escape pressed while a right-click
  menu is opening (before it takes focus) must only close the menu and
  keep the selection, on the preview and the real canvas. Today it reaches
  the canvas and clears the selection.
- Shift+1 (preview): when the Reset all positions dialog closes, focus
  returns to the canvas, so Shift+1 fits the view right away, as on the
  real canvas.
- Then add CHANGELOG lines under Fixed for what users would notice, run
  `bun run check`, `bun run test`, `bun scripts/acceptance.ts` and
  `bun scripts/ci/links.ts`, wait for every check on the pull request,
  write its description (test plan as plain bullets) and mark it ready
  with `gh pr ready <n>`.
Tests: an SE-05.3 test on both pages (open a menu and press Escape at once,
the selection stays); a CV-05.1 test on both pages (reset, close the
dialog, Shift+1 fits); vitest.
Done when: both tests pass on both pages in CI and the pull request is
ready.

## Handoff

Part 1 (done, 2 commits on fix/preview-fixes):
- Template ids: `addColumnsFromTemplate` in
  `design-preview/preview-diagram.svelte.ts` now gives each template
  column `newId("column")` instead of `<table>.<name>`, which clashed with
  a renamed column that kept that id. The unit tests in
  `preview-diagram.svelte.test.ts` that expected `<table>.<name>` ids now
  expect any id and check the table's ids are distinct. E2E:
  `tests/e2e/preview-fixes-template-ids.spec.ts` (CO-21.1, both pages:
  rename users.id to legacy_id, add Id primary key, 6 distinct rows in
  the list and on the canvas).
- Note Escape: `canvas-ui/sticky-note.svelte` (shared by both canvases)
  now handles Escape in the note field by blurring it, so the blur
  handler saves and closes; before, it removed the field first and the
  preview lost a new note's text. E2E:
  `tests/e2e/preview-fixes-note-escape.spec.ts` (SN-01.1, both pages).
- Local: web vitest 302 passed, `bun run check` clean. Run
  `bunx --bun svelte-kit sync` once in `apps/web` before a bare
  `bunx --bun vitest run` in a fresh worktree.
- Left for Part 2: CHANGELOG lines (template ids after a rename, note
  Escape keeps the text) along with its own two fixes.
- CI on `ed0decb`: the old preview test in
  `editor-design-preview.spec.ts` (templates add common columns) found
  rows by `categories.created_at`; it now finds them by name. Any new test
  must find template-added rows by name, not by id.

Part 2 (done, on fix/preview-fixes):
- Menu Escape: `isInMenuOrDialog` in `commands/shortcuts.ts` (used by
  both canvases' key handlers and the real canvas's paste) is also true
  while any `[role=menu][data-state=open]` is on the page, so no shortcut
  runs while a menu is open and has not taken the focus yet; the menu's
  own Escape layer closes it. E2E:
  `tests/e2e/preview-fixes-menu-escape.spec.ts` (SE-05.3, both pages: 2
  tables selected, right-click, an Escape keydown sent from the body, the
  menu closes, still 2 selected).
- Shift+1: the cause was the key, not the focus. The preview matched
  only `event.key === "!"`; Playwright (and some keyboard layouts) send
  `key: "1"` with Shift for Shift+1 (its US layout map gives the shifted
  key only for `Digit1`, not for `1`), so the first CI run of the new
  test failed on the preview even with the focus on the page.
  `preview-editor.svelte` now matches Shift+1 by `event.code ===
  "Digit1"` (`isFitToViewKey`, also while presenting), as it already did
  for Shift+2 and as the real canvas's `matchesShortcut` does. No focus
  or dialog change. E2E: `tests/e2e/preview-fixes-reset-fit.spec.ts`
  (CV-05.1, both pages: Cancel, Escape and confirm, each followed by
  Ctrl+0 then Shift+1 and a zoom below 100%). Earlier preview tests that
  pressed Shift+1 only passed because the preview opens fitted.
- Owner request (2026-12-04), start page: the Sample diagram section is
  now Design previews, with the owner's suggested text (demos of the full
  editor as it is being designed, features not built yet, create your own
  diagram for today's features, changes not saved) and a Preview badge on
  the Online shop and Blog cards (`designPreviews`,
  `designPreviewsHint`, `designPreviewCardBadge` in `en.ts`;
  `routes/+page.svelte`, `diagrams/sample-diagram-card.svelte`).
  `diagram-list.spec.ts` reads the new heading, text and two badges;
  `.github/CONTRIBUTING.md` names the section; a CHANGELOG line under
  Changed.
- CHANGELOG: four lines under Fixed (menu Escape, note Escape, template
  ids, Shift+1 after the reset dialog).
- Local: web vitest 302 passed, `bun run check` clean.


## Log

- 2026-12-04 Adviser: task file, 2 parts.
- 2026-12-04 Part 1: preview template columns get fresh ids (CO-21.1 test).
- 2026-12-04 Part 1: Escape in a note saves its text (SN-01.1 test); Part 1 done.
- 2026-12-04 Part 1: the old preview templates test finds template rows by name.
- 2026-12-04 Part 2: shortcuts ignore keys while a menu is open, focused or not (SE-05.3 test).
- 2026-12-04 Part 2: preview reset dialog leaves the focus on the page (CV-05.1 test), changelog; Part 2 done.
- 2026-12-04 Part 2: CI showed the preview's Shift+1 matched only `!`; it matches Digit1 now, the focus change is undone.
- 2026-12-04 Part 2: start page sample cards are Design previews with a Preview badge (owner request).
