# relationship-line-colors A color for each relationship line (#836 RL-13)

The owner asked on 2026-12-18 for a color per relationship line: by default a line keeps today's color, and the expanded relationship popup offers a color choice, so the lines of many tables are easier to tell apart. A new feature, RL-13, with three criteria in `docs/plans/acceptance/01-canvas-editor.md`. The design preview (`/d/online-shop`) gets the choice first and the owner looks at it before the real canvas follows (D1).

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue relationship-line-colors part N from docs/plans/tasks/relationship-line-colors/README.md.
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
| Worktree | `worktrees/relationship-line-colors` (the only feature worktree) | 2026-12-18 |
| Branch | `feat/relationship-line-colors` from `origin/develop` at `f562dc0e`; each part pulls it first | 2026-12-18 |
| Commits | `<type>:[#836] summary` | 2026-12-18 |
| Pull request | #840 (draft; part 3 marks it ready) | 2026-12-18 |
| CI | every part | 2026-12-18 |
| Issues | #836 (RL-13); part sub-issues #837 to #839 (label `part`) | 2026-12-18 |
| Criteria | RL-13.1 to RL-13.3 (tests name them; the adviser ticks them at the fold) | 2026-12-18 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/relationship-line-colors`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): RL-09.2, SE-10.1, SE-04.1, WS-02.3, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. Never push a commit that changes only this README to dodge a flake; say so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Design preview parity: the preview is the owner's reference; the real canvas matches it. The preview changes only as D1 says. Behavior tests run the same steps on both pages.
- No core or file format change (D2): `relationship.color` and `relationship.update`'s `color` exist in both cores. If a part finds otherwise, it stops and says so.
- Speed: PF-01.4 to PF-01.6 and CV-25.4 keep passing with no budget change.
- App: the changed package's Vitest and `bun run check`. Never run Playwright locally.
- No user-visible change until part 3, which adds the `CHANGELOG.md` line. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/relationship-line-colors/`.

## Shared result files

- `apps/web/src/lib/features/canvas-ui/relationship-popup-view.svelte`, `relationship-line.svelte`, a new `line-colors.ts` (the choices).
- `apps/web/src/lib/features/design-preview/` (`preview-diagram.svelte.ts`, `canvas/relationship-popup.svelte`, `canvas/preview-canvas.svelte`).
- `apps/web/src/lib/features/canvas/` (`relationship-popup.svelte`, `edges/relationship-edge.svelte`, `plain-lines-layer.svelte`).
- `apps/web/src/lib/features/canvas-ui/image-export/svg-lines.ts`, `diagram-svg.ts`.
- `apps/web/tests/e2e/relationships-line-colors.spec.ts`, `design-parity-line-colors.spec.ts`.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-preview-line-colors.md` | opus | #837 | The design preview's popup offers Default and the 12 table colors in its expanded details, and the preview draws a colored line (RL-13.1, RL-13.2 on the preview); then the owner's look (D1) |
| 2 | `part-02-real-canvas-line-colors.md` | opus | #838 | The real canvas: the popup's choice through `relationship.update` as one undo step, saved, drawn on Svelte Flow's lines and the plain lines; behavior tests on both pages and a parity comparison (RL-13.1, RL-13.2) |
| 3 | `part-03-image-export-and-ready.md` | opus | #839 | Image export draws each line in its color (PNG and SVG, both styles), the CHANGELOG line, the pull request ready (RL-13.3) |

## Status

- [x] Plan drafted 2026-12-18.
- [x] Part 1 Preview line colors, then the owner's look (RL-13.1, RL-13.2): done 2026-12-18; CI on `561ff93f` green except the two D5 parity comparisons; the gate (D1) is next
- [x] Part 2 Real canvas line colors (RL-13.1, RL-13.2): done 2026-12-18; CI on `bf119e9f` green (all 55 check runs, after one re-run of PG-11.2)
- [ ] Part 3 Image export and ready (RL-13.3)

## Decisions

- D1 (2026-12-18, the owner): the design preview gets the line color choice first; part 1 ends at a gate: the adviser shows the owner the preview and starts part 2 only after the owner approves or their changes are made. The owner approved changing the preview for this when describing the feature ("yes. these are correct"). Closed 2026-12-18: the owner approved the preview ("Approved").
- D2 (2026-12-18, adviser): no core or file format change. A relationship has had `color` (hex or null, DBML ref `color`) since format version 1; both cores' `relationship.update` and `objects.recolor` take it, render data carries it, and the DBML writer already writes it. The choices are the 12 table colors (the owner's choice), stored as the palette's hex as tables store theirs and drawn with the theme token of the same name (`tableColorStyle`), so they read well in both themes; a color from elsewhere is drawn as it is.
- D3 (2026-12-18, adviser default, the owner sees it at the gate): a colored line keeps its color when hovered or selected; its highlight stays the wider stroke, the moving dashes and the highlighted columns. A line with no color keeps today's look in every state (muted, blueprint when highlighted).
- D4 (2026-12-18, adviser default, the owner sees it at the gate): the choice sits in the popup's expanded details under on delete and on update, labeled "Line color", as a row of round swatches like the group color choice: Default first (today's line color, with a slash or ring), then the 12 colors in the palette's order, each with its name as its accessible label and tooltip.
- D5 (2026-12-18, adviser): the two expanded popup parity comparisons in `design-parity.spec.ts` (a selected line's popup, collapsed and expanded; RL-12.5's hand-shaped line popup and menu) stay red from part 1 until part 2: the preview's popup has the Line color row before the real canvas's does. Part 1's Done when was wrong to ask for every parity comparison; it now excepts these two, and part 2's Done when needs them green again.

## Handoff

- Done: part 2. `RelationshipActions.setColor(relationship, color)` (`commands/relationship-actions.svelte.ts`): one `relationship.update` with `{ color }` labeled `labels.change`, nothing when the color is the same in any letter case. `tableColorHex(name)` in `canvas/table-colors.ts`. The real popup (`canvas/relationship-popup.svelte`) passes `lineColor` (`tableColorName` of the stored hex, so a color outside the palette checks no swatch) and `onLineColorChange` (palette hex or null through `setColor`). `edges/relationship-edge.svelte` passes `color` (`tableColorStyle` of the stored color, a derived `lineColor`) to `RelationshipLine` and `LineLabel`. `plain-lines-layer.svelte` gives a colored plain line `style="color: ..."` and `data-line-color` on its path (full color, as `RelationshipLine` draws a colored line, not the muted 70%). Flow elements reuse lines by render object identity, so a color change rebuilds them with no change there.
- Tests: Vitest `RL-13.1` in the new `commands/relationship-actions.svelte.test.ts` (hex sent as one update, null clears, same color sends nothing; a recording fake session) and in `canvas/table-colors.test.ts` (`tableColorHex` round trip). Playwright: `relationships-line-colors.spec.ts` runs the three part 1 tests on both pages (`lineColorSides = ["preview", "real"]`) and adds, real only, `RL-13.1 the line color is saved with the diagram` (Teal, Save in this browser, the stored document's relationship has `#0d9488`, reload keeps the teal line) and `RL-13.2 a colored line keeps its color in the plain lines layer` (2000 generated tables at 20% with Optimized view: the first line teal, the second `#ff00aa` drawn as it is, the third muted). New `design-parity-line-colors.spec.ts`: `RL-13.2 and CV-19.4 a colored line, selected, with its expanded popup, matches the design preview` per theme (`payments.coupon_id->coupons.id` colored teal through the popup on both pages; the expanded popup, then the line with its handles). Locally the changed files' Vitest passes and `bun run check` passes except the two unbuilt WASM module imports.
- CI on `5a84312c`: the D5 comparisons passed again (the real popup now has the row) and the expanded popups matched; three failures, fixed in the next commit. (1) The real side of `relationships-line-colors.spec.ts` found no exposed point on the line at Playwright's default 1280x720 (the real editor's panels): the spec now uses 1600x1000, as `canvas-behavior.spec.ts` does. (2) `relationships.spec.ts` RL-04.2 (real): the expanded popup, taller with the Line color row as on the preview, covered the canvas controls' Undo button on the blog at 1280x720; that test now sets 1600x1000. A user with a small window can see the same overlap on both canvases (the owner's approved design). (3) The new parity comparison differed by 11 pixels, the same 8 positions in both themes, all on another line's anti-aliased edge where three lines end at `orders.id` (both canvases draw lines in document order, so the stacking is the same); the comparison now colors `payments.coupon_id->coupons.id`, whose ends no other line shares.
- CI on `bf119e9f` (the last code commit): all 55 check runs passed, the RL-13 tests on both pages, the new parity comparison and the two D5 comparisons included. `e2e (app 3/3)` first failed on `saving-save-as.spec.ts:77` PG-11.2 (real): the Save as dialog did not open on Ctrl/Cmd+Shift+S, twice in that attempt; this part touches no saving or shortcut code, it passed on `5a84312c` and on a re-run of the failed jobs. The adviser may want to add it to the known flakes. This README-only commit, which ticks Status, runs CI again with nothing new to test.
- Left: part 3 (image export draws each line in its color, PNG and SVG, both styles; the CHANGELOG line; the pull request ready).
- Decisions: none new.
- Files: `apps/web/src/lib/commands/relationship-actions.svelte.ts`, `relationship-actions.svelte.test.ts`; `apps/web/src/lib/features/canvas/relationship-popup.svelte`, `edges/relationship-edge.svelte`, `plain-lines-layer.svelte`, `table-colors.ts`, `table-colors.test.ts`; `apps/web/tests/e2e/relationships-line-colors.spec.ts`, `design-parity-line-colors.spec.ts`, `relationships.spec.ts` (RL-04.2 viewport); this README.
- Open questions: none.
