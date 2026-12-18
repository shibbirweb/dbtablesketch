# Part 9: status table, counts, ready

## Goal

`docs/plans/acceptance/README.md` has a status row for every Phase 2 feature and a status line whose counts match the files; every check passes; the pull request has its description and is ready.

## Read first

- `README.md` (rules, every Decision) and the Handoff (each part's criteria count).
- `docs/plans/acceptance/README.md` (all).

## Known facts

- (2026-12-19, adviser) Before this task: 0 / 177 features, 542 / 544 criteria ticked. Every new criterion is unticked, so the ticked count stays 542 and the totals grow by the parts' counts (plus any new feature IDs such as DB-15 or IM-15).
- (2026-12-19, adviser) The sentence under the status line names the phases with written criteria: add Phase 2.

## Code

Files: `docs/plans/acceptance/README.md`, this plan's README.

1. Run `bun scripts/acceptance.ts`; fix any row or count it reports.
2. Check every 0.3.0 feature has a section: `gh issue list --milestone "0.3.0: Sharing, history, formats and code mode" --state open -L 100 --json title --jq '.[].title'`, take each ID in brackets and grep it as `^## <ID> ` in `docs/plans/acceptance/`. List any missing one in Handoff and stop with `Part 9 blocked: <IDs> have no criteria`.
3. Add the totals from each part's Handoff and compare with the status line.
4. Run `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts`, `bun scripts/ci/links.ts` and the plan validator (`bun .claude/skills/split-plan-skill/scripts/validate_plan.js docs/plans/tasks/phase-2-criteria`, check it prints OK).
5. After CI passes on the head commit: write the pull request description (what each part added, the decisions, the counts; a Test plan of plain bullets; no Closes line) with `gh pr edit`, then `gh pr ready`.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When every 0.3.0 feature has criteria, the status line matches the files, every check on the head commit passes and the pull request is ready.

## Review before ending

- `git diff origin/develop --stat` lists only docs (and the roadmap files if the part added a feature ID).
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
