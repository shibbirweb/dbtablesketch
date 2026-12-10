# Part 3: Warning

## Goal

Past 80% of a known limit (the JS heap limit, the storage quota, the 4 GB WASM limit once the Rust core reports WASM memory) the status bar summary turns amber and one toast per session suggests the simpler view or Save to file (PF-02.3), with unit tests.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 2; `docs/plans/04-decisions.md` D12 (warning).
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/memory-panel`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#257] ...` or `test:[#257] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
