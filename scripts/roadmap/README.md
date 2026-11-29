# Roadmap sync

Keeps GitHub in line with the plan docs: labels, milestones, the project board and one issue per planned feature.

- Feature issues come from `docs/plans/02-feature-inventory.md` and `docs/plans/05-code-mode.md` (every `- XX-NN ...` item); each feature's phase comes from `docs/plans/03-feature-scope.md`, and the phase decides the release milestone.
- Labels, milestones, areas and the non-feature issues (planning, spikes, upkeep) are in `config.ts`.
- `roadmap-issue-numbers.json` maps each feature ID to its issue number and project item, so running the sync again only updates what changed.
- `roadmap-project.json` holds the project board's number, id and fields.

```bash
bun scripts/roadmap/plan.ts            # count the roadmap issues per milestone
bun scripts/roadmap/plan.ts --check    # fail on duplicate IDs, IDs without an area, unplanned features (CI)
bun scripts/roadmap/sync.ts --dry-run  # print what would change on GitHub
bun scripts/roadmap/sync.ts            # sync labels, milestones, project board and issues
```

To change a feature, edit the plan docs and run the sync; never edit a roadmap issue's text on GitHub, since the next sync replaces it. Features removed from the plan are listed at the end of a run, to close or re-plan by hand.

Board Status is set to Todo only when an issue is first added to the board; a later phase or milestone change updates Area, Phase and Target and keeps whatever Status the item has (for example Done).

Tests: `plan.test.ts` covers parsing and the checks; `sync.test.ts` runs the sync against `fake-gh.ts`, an in-memory stand-in for `gh`, and proves a second run changes nothing (`bun run test`).
