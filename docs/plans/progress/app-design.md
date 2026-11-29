# App design preview (#94 and related)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/app-design` |
| **Branch** | `feat/app-design` |
| **Owned folders** | `apps/web/`, `packages/ui/`, `docs/wiki/`, `docs/plans/11-ui-architecture.md`, plus `CHANGELOG.md` and this file |
| **Pull request** | #329 merged (`cc12630`); #331 (open, into `develop`): the note toolbar fix |
| **Status** | in review: #331 waiting for CI; the adviser merges it |

PRs #327 (the first app design preview) and #329 (its follow-up) are merged; #331 fixes the
note toolbar. The editor is an editable design preview on an in-memory sample
(`apps/web/src/lib/features/design-preview/`, `PreviewDiagram` with command-shaped methods
and undo; Phase 1 replaces it with CoreClient calls). No acceptance criteria are ticked:
these are design previews, not the real editor.

## Next up

1. Read `AGENTS.md`, this file and `docs/plans/11-ui-architecture.md` (Editor layout,
   Interaction rules, the Relationship popup note). The adviser session in the main folder
   merges pull requests; never merge your own.
2. `develop` (with #330) is merged in. Record progress only in this file, never in
   `docs/plans/PROGRESS.md`.
3. Check CI on #331 (`gh pr checks 331`); every check, CodeQL
   included, must pass. Fix anything that fails on this branch.
4. Run the app to look at it: `cd apps/web && bun run dev --port 5174 --host 127.0.0.1`,
   open http://127.0.0.1:5174/d/online-shop (light and dark, 360, 768 and 1440 px).
5. Tests while developing: only what you change (`bun run --filter @dbtablesketch/web
   typecheck`, `bunx --bun eslint apps/web`, Prettier on the changed files). Playwright once
   before pushing, one heavy job at a time across worktrees: from `apps/web`,
   `bun ../../scripts/run-exclusive.ts bunx playwright test` (or `bun run test:e2e`, which
   already uses it; needs Node from `.nvmrc`: `export
   PATH="$NVM_DIR/versions/node/v26.13.1/bin:$PATH"`). The app suite has 24 tests in
   `apps/web/tests/e2e/` and passed at `b213399`. Prettier under Bun may be killed on this
   machine; run `node node_modules/prettier/bin/prettier.cjs` with the `.nvmrc` Node instead.
6. Open owner requests: none outstanding. The last one (done) was that the open note
   toolbar hid its palette toggle; it now opens to the toggle's left, in the same row. Wait for the
   owner's next feedback on the preview before adding features.
7. Known limits to mention if asked: a free-spinning mouse wheel may pan instead of zoom
   (Ctrl or Cmd + wheel always zooms); dragging lines, notes' handles and connection dots is
   pointer only (the keyboard way to link is a column's `...` > Link to); fit to view never
   goes below 45%.

## Update log

- 2026-11-30: `52f4607` feat:[#71] bend relationship lines in any direction and route them around other tables
- 2026-11-30: `51f85b0` feat:[#65] relationship popup: kind, optional ends, on delete and on update
- 2026-11-30: `a285d29` docs:[#65] record the follow-up pull request
- 2026-11-30: `0accc4d` feat:[#65] relationship chips under linked columns behind a toggle
- 2026-11-30: `30d660c` feat:[#59] index columns from a dropdown, in order
- 2026-11-30: `dcd4a10` feat:[#1] smooth pinch and wheel zoom around the pointer
- 2026-11-30: `8beb7ef` feat:[#1] move tables, notes and groups anywhere on a canvas with no edge
- 2026-11-30: `c707f0f` feat:[#42] column comments, shown on the canvas with a toggle (CO-12.3 added)
- 2026-11-30: `bfcbd8b` feat:[#42] comment field under every column behind the table's comments button
- 2026-11-30: `88f4a03` feat:[#65] relationship popup as a kind bar with Options, placed off tables and the line
- 2026-11-30: `7e9c9a3` fix:[#65] popup stays near its line and off its own two tables only
- 2026-11-30: `2bc4692` fix:[#1] pan empty canvas at every zoom
- 2026-11-30: `5d7acec` feat:[#83] resize notes, note colors and text size behind a toolbar toggle; connection dots keep their screen size
- 2026-11-30: `b213399` feat:[#33] column type picker: grouped, filterable, aliases, parameters kept, custom types flagged
- 2026-11-30: handoff note written (this file)
- 2026-11-30: chore:[#94] merge develop (parallel work process, #330) into feat/app-design; took develop's `PROGRESS.md`
- 2026-11-30: fix:[#83] the note toolbar opens beside its palette toggle instead of covering it (owner report); the note e2e test closes it with the toggle
- 2026-11-30: #329 merged by the adviser as `cc12630` (branch restored at `81443f9`); opened #331 for the note toolbar fix
- 2026-11-30: feat:[#43] drag columns by a grip to reorder them in the Tables list, Alt+arrow keys and the menu move them one place, announced; one undo step
