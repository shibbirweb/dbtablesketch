# Part 4: Apply findings

## Goal

Apply every drift and superseded row's Action to `docs/plans/12-phase-0.md`, file each gap row as an issue, fill the Result column, and mark the pull request ready. Rows whose Action starts with `adviser:` stay for the fold.

## Read first

- `README.md` (rules) and Handoff from part 3.
- `findings.md` (all rows).
- `docs/plans/12-phase-0.md`, only the lines the rows name.

## Known facts

- None yet.

## Code

To be written just before this part starts.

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
