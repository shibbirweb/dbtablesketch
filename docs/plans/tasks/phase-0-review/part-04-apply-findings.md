# Part 4: Apply findings

## Goal

Apply every drift and superseded row's Action to `docs/plans/12-phase-0.md`, file each gap row as an issue, fill the Result column, and mark the pull request ready. Rows whose Action starts with `adviser:` stay for the fold.

## Read first

- `README.md` (rules) and Handoff from part 3.
- `findings.md` (all rows).
- `docs/plans/12-phase-0.md`, only the lines the rows name.

## Known facts

- Checked by the adviser on `ff13a04` (2026-12-10): `findings.md` has R01 to R83: 58 holds, 21 drift, 1 superseded (R60), 3 gaps (R11, R37, R38). R07 is `adviser:` (left for the fold).
- Every old phrase in the drift actions occurs exactly once in `12-phase-0.md`. Two of them span a line break in the doc, so match them across the wrap: R30 (`Vitest runs the workspaces (...)`, around `:148`) and R69's second edit (`both rulesets and the merge settings`, around `:437`). Re-wrap the edited paragraph lines to about 75 columns like the lines around them; table rows stay on one line.
- In the actions, `\`` and `\|` are escaped for the table: write plain backticks and pipes in the doc.
- The adviser amends four actions (this section wins over the row's Action text):
  - R21: the new text ends `(the \`bun\` entry is accepted; its security pull requests wait for Dependabot security updates to be turned on, #<R11 issue>)` instead of `wait for R11's setting)`. The doc never names findings IDs.
  - R11 also gets a pointer edit at `:47`: `turn on Dependabot security updates;` -> `turn on Dependabot security updates (still off on 2026-12-10, #<R11 issue>);`.
  - R37 also gets a pointer edit at `:184`: ``as artifacts for `acceptance` `` (the end of that bullet) -> ``as artifacts for `acceptance` (so far only the Bun and Vitest reports reach it, #<R37 issue>)``.
  - R38 also gets a pointer edit at `:189`: `form for Dependabot (verify)` -> `form for Dependabot (not yet for titles and the Signed-off-by trailer, #<R38 issue>)`.

## Code

No code. In this order:

1. File the three gap issues first (their numbers go into the edits). Each one:

   ```
   gh issue create --label task --label "area: distribution" --title "<title>" --body "<body>"
   ```

   | Row | Title | Body |
   |---|---|---|
   | R11 | `Turn on Dependabot security updates` | The row's body text (after the `/` in its Action), then a blank line and `Found in the Phase 0 review (#507), findings R11.` |
   | R37 | `Feed Playwright and Rust test results to the acceptance check` | the same, with `findings R37.` |
   | R38 | `The pr check refuses Dependabot pull requests` | the same, with `findings R38.` |

   Keep the bodies free of em-dash characters and of `Closes`/`Fixes` words.
2. Edit `docs/plans/12-phase-0.md`, top to bottom: R01, R04 (two edits), R11 pointer, R12, R14, R17, R16, R18, R21 (amended), R30, R32, R33 (two new rows after the `acceptance` row of the W3 table), R37 pointer, R38 pointer, R40, R51, R56, R57, R59 (two edits), R60 (one new paragraph right under the `## W9` heading, followed by a blank line), R69 (two edits), R75, R78, R81.
3. After the edits: every old phrase is gone (`grep -c` on a short piece of each prints 0) and `git diff --stat origin/develop -- docs/plans/12-phase-0.md` shows only that file changed in `docs/plans/` apart from the plan folder.
4. Fill Result in `findings.md` for every row: `none` for holds, `edited` for drift and superseded rows (also R60), `#<issue>, pointer edited` for R11, R37 and R38, `left for the adviser's fold` for R07.
5. Count rows by Kind for the pull request description: `grep -c "| holds |" ...`, the same for drift, superseded and gap.

- Pattern to copy: none.
- Pull request description (step 5 of Steps): a short summary (83 promises checked; counts by Kind; the doc edits; the three issues by number; R07 left for the fold), `Part of #507`, and a test plan of plain bullets (no checkboxes): `bun scripts/ci/no-em-dash.ts`, `bun scripts/ci/links.ts`, CI green on the head commit. Set it with `gh pr edit 512 --body-file <file in ~/prefetch/dbtablesketch/phase-0-review/>`, then `gh pr ready 512`.

## Steps

1. `git pull` on `docs/phase-0-review`.
2. Follow the Code section: the edits, then the issues, then Result for every row.
3. `bun scripts/ci/no-em-dash.ts`, `bun run format:check`, `bun scripts/ci/links.ts` if the edits touch links.
4. Tick this part in Status and rewrite Handoff, commit, push, wait for every check (CodeQL too) and fix what this part broke.
5. Write the pull request description (summary: counts by Kind, the gap issues; test plan as plain bullets; `Part of #507`) and run `gh pr ready 512`.

## Done when

- Every row has a Result; every drift and superseded row not marked `adviser:` reads `edited`; every gap row names its issue.
- Every check on the head commit passes; the pull request is ready.

## Review before ending

- `git diff origin/develop -- docs/plans/12-phase-0.md` holds only the edits the rows list.
- Tick this part in README Status and rewrite README Handoff.
