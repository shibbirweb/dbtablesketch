# Part 2: Workstreams W1 to W5

## Goal

Add `findings.md` rows for W1 (repository and community files), W2 (workspaces and skeletons), W3 (CI with gate jobs), W4 (version script and changelog) and W5 (acceptance check), `12-phase-0.md:102` to `:261`. W6 onwards is part 3.

## Read first

- `README.md` (rules, the findings row format) and Handoff from part 1 (the next free ID).
- `docs/plans/12-phase-0.md` lines 102 to 261.
- `findings.md` (to continue its IDs and not repeat part 1's rows).

## Known facts

- Part 1's rows cover the done-when bullets, W0 and Runtimes; do not repeat them (refer to their IDs instead, for example for the ruleset and `workflow-gates.test.ts`).
- Checked by the adviser on `develop` at `d8252ae` (2026-12-10): root `package.json` workspaces are `apps/*`, `packages/*` and `website`; devDependencies pin `typescript` 6.0.3, `eslint` 10.15.0, `prettier` 3.10.1, and include `eslint-plugin-svelte` and `prettier-plugin-svelte`. `eslint.config.js:41` and `:42` set `curly` and `eqeqeq`. `.prettierignore` starts with `*.md`. There is no `bunfig.toml` at the root. `crates/` holds only `dbtablesketch-core`; its `Cargo.toml` has no `[dependencies]`.
- `ci.yml` jobs now: `changes`, `rust`, `js`, `docs`, `pr`, `version`, `acceptance`, `roadmap`, `e2e` (a matrix: `e2e (app 1/3)` to `e2e (app 3/3)`, `e2e (parity 1/2)`, `e2e (parity 2/2)`, since #428), `performance`, `sql` (MySQL 8.4, PostgreSQL 15 and 19) and `passed`. The website's e2e runs in `website.yml`, not in `ci.yml`. No `uses:` line in either workflow lacks a 40-character SHA pin.
- The `acceptance` job (`ci.yml:152` to `:185`) writes JUnit reports for the Bun script tests and each Vitest package, then runs `bun scripts/acceptance.ts --reports test-reports`. It does not download the e2e jobs' Playwright artifacts, and no job writes a Rust JUnit report (no `cargo2junit` or `nextest` in `ci.yml`). Decide from `scripts/acceptance.ts` how Playwright and Rust criteria then count (drift if a later decision covers it, gap if not).
- `scripts/roadmap/sync.ts` writes to GitHub unless `--dry-run`; this part never runs it. Use `bun scripts/roadmap/plan.ts --check` instead.

## Code

No code. Checks, one row each (or one grouped row where they share a cause), in the doc's order:

- W1 (`:102` to `:121`)
  1. First commit: `git show --stat --format=%h c0ae25f | head -60`, then `ls` the files the doc lists (`README.md`, `LICENSE`, `CHANGELOG.md`, `AGENTS.md`, `CLAUDE.md`, `.editorconfig`, `.gitignore`, `.gitattributes`, `scripts/roadmap/`, `.github/` community files and templates). `head -3 LICENSE` names AGPL-3.0.
  2. `main` from the same commit and the default branch: part 1's R02 (main at `c0ae25f`); refer to it, no new row unless something differs.
  3. Labels, milestones, board, roadmap issues: `gh label list -L 200 --json name --jq length`, `gh api "repos/shibbirweb/dbtablesketch/milestones?state=all&per_page=100" --jq length`, `bun scripts/roadmap/plan.ts --check`.
  4. `dependabot.yml`: the three entries (read the file); the "(verify the `bun` ecosystem)" marker: `gh pr list --state all --author app/dependabot -L 20 --json number,title,state,createdAt` and R11 (security updates are off, so no Bun security pull request can appear yet). Drift: the verify marker can be removed or reworded by what you find.
  5. Discussions on and private vulnerability reporting on are part 1's R10; here only the categories against `.github/DISCUSSION_TEMPLATE` (`ls .github/DISCUSSION_TEMPLATE`), through a read-only GraphQL query (allowed in this part although `gh api graphql` sends a POST): `gh api graphql -f query='{repository(owner:"shibbirweb",name:"dbtablesketch"){discussionCategories(first:20){nodes{name slug}}}}'`.
- W2 (`:123` to `:160`)
  6. Root `package.json`: workspaces (now with `website`), the six scripts on the Bun runtime, `packageManager` (`sed -n 1,20p package.json`).
  7. Pinned versions: Bun, Rust, Node, TypeScript 6.0.3, ESLint 10, Prettier 3 (facts above); the "at least two weeks old" rule: look for a tool that enforces it (`grep -rn "minimumReleaseAge\|minimum-release-age" bunfig.toml package.json .github 2>/dev/null`); if none, Kind is your call (a working rule with no check is `holds` only if the doc presents it as a rule for people).
  8. Prettier and ESLint scope (facts above).
  9. `scripts/roadmap/plan.ts` and `noUncheckedIndexedAccess`: `grep -n "noUncheckedIndexedAccess" tsconfig*.json`, `bun scripts/roadmap/plan.ts --check`.
  10. Root `Cargo.toml`: `sed -n 1,40p Cargo.toml` (`[workspace.package] version = "0.0.0"`, edition, license `AGPL-3.0-only`, repository, `[workspace.lints]`).
  11. Core crate: `cat crates/dbtablesketch-core/Cargo.toml`, `grep -c "#\[test\]" crates/dbtablesketch-core/src/*.rs`; wasm and server crates absent (`ls crates`).
  12. Shared config files: `ls tsconfig.base.json .prettierrc.json eslint.config.js rust-toolchain.toml clippy.toml rustfmt.toml` (the doc says "Prettier and ESLint configs at the root").
  13. Test runners apart: the root `test` script (`bun test --pass-with-no-tests ./scripts`, then each workspace's `test`); `grep -n '"test"' apps/*/package.json packages/*/package.json website/package.json`.
- W3 (`:162` to `:222`)
  14. The job table against `ci.yml` (one row per job that differs, one grouped row for those that hold): for each job read its steps (`grep -n "^  [a-z0-9-]*:$" .github/workflows/ci.yml` gives the job lines). Expected drift: `e2e` is five shards and the website's e2e lives in `website.yml`; `performance` and `sql` are not in the table.
  15. No-ops and the gate rules: `bun test scripts/ci/workflow-gates.test.ts` (or refer to part 1's row).
  16. Every check a Bun script with tests: `ls scripts/ci/`, which scripts have no `*.test.ts` (for example `no-em-dash.ts`, `links.ts`, `changes.ts`, `gate.ts`, `sync-required-checks.ts`; `docs-checks.test.ts` may cover some).
  17. SHA pins (fact above) and Dependabot weekly for actions (W1 row).
  18. JUnit reports (fact above): which jobs write them, which `acceptance` reads.
  19. `pr` check on merge commits and Dependabot's `chore:[#310]: ...` (verify): `grep -n "dependabot\|Dependabot" scripts/ci/pr-check.ts`, `bun test scripts/ci/pr-check.test.ts`, and a real Dependabot title from item 4.
  20. License check: the allow list and exceptions (`grep -n "MIT\|Apache\|BlueOak" scripts/ci/licenses.ts | head`, `cat scripts/ci/license-exceptions.json`); `cargo-deny` not yet (Phase 1b, holds).
  21. CodeQL: `gh api repos/shibbirweb/dbtablesketch/code-scanning/default-setup --jq '.state, .languages'`; the "(verify)" for Rust resolves to what that prints; the ruleset's code scanning rule is part 1's row.
- W4 (`:224` to `:261`, first half)
  22. Commands: `bun scripts/version.ts show`, `bun scripts/version.ts check`, `bun scripts/version.ts next beta` and `next minor` (read-only), `bun scripts/version.ts notes | head`. Never run `bump` or `changelog` (they write files); check they exist in the source (`grep -n "bump\|changelog" scripts/version.ts | head`).
  23. Edge cases and settled details: `bun test scripts/version.test.ts`, and the test names for no tag as `0.0.0`, `beta` refused without `feat:`/`fix:`, `git tag --list`, empty `[Unreleased]` with headings (`grep -n "test(" scripts/version.test.ts`).
  24. Release workflows not yet (DR-04, end of Phase 1): `ls .github/workflows`.
- W5 (`:240` to `:261`)
  25. `bun scripts/acceptance.ts` passes locally; `bun test scripts/acceptance.test.ts`; each failure rule in the doc has a test (`grep -n "test(" scripts/acceptance.test.ts`).
  26. Reports: the empty-folder error, Rust tests matched by function name, Playwright reports (facts above).

- Pattern to copy: part 1's rows in `findings.md`.

## Steps

1. `git pull` on `docs/phase-0-review`.
2. Follow the Code section; write each row as soon as its check is done (clean stop point: after the last W3 row).
3. `bun scripts/ci/no-em-dash.ts`, `bun run format:check`.
4. Tick this part in Status and rewrite Handoff, commit, push, wait for CI and fix what this part broke.

## Done when

- Every promise in W1 to W5 (each file, folder, script, job and rule the sections name) is in a row with evidence, Kind and Action.
- CI passes on the head commit.

## Review before ending

- Re-run two of the checks and compare with the rows.
- Tick this part in README Status and rewrite README Handoff.
