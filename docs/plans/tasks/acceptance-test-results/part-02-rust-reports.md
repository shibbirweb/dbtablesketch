# Part 2: Rust reports

## Goal

The Linux `rust` job writes JUnit with cargo-nextest and uploads it as `junit-rust`; `acceptance` downloads it with the other `junit-*` reports and matches a Rust test by its function name under its `// AC.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- ` comment:Handoff from part 1; `.github/workflows/ci.yml` (the `rust` job).
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `ci/acceptance-test-results`.
2. Follow the Code section.
3. Local checks: `bun test scripts/acceptance.test.ts scripts/ci/workflow-gates.test.ts`, `bun run check`.
4. Commit (`ci:[#514] ...`), push, wait for every check on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming DR-06.
- CI passes on the head commit.

## Review before ending

- `bun test scripts/ci/workflow-gates.test.ts` passes and no job-level `if` was added.
- Tick this part in README Status and rewrite README Handoff.
