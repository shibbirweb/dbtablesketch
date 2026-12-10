# Part 2: Rust reports

## Goal

The Linux `rust` job writes JUnit with cargo-nextest and uploads it as `junit-rust`; `acceptance` downloads it with the other `junit-*` reports, places it in the `rust` suite by its file name and matches a Rust test by the function name under its `// AC:` comment.

## Read first

- `README.md` (rules, decisions) and the Handoff from part 1.
- `.github/workflows/ci.yml`: the `rust` job (lines 47 to 71) and the `acceptance` job (lines 155 to 195).
- `scripts/acceptance.ts` lines 153 to 230 (`rustTests`, `resultSuite`, `junitResults`) and 236 to 270 (`testPassed`, `criterionPassed`).
- `scripts/acceptance.test.ts`: the `junitResults` and `criterionPassed` tests part 1 added (search `DR-06`).

## Known facts

- (2026-12-10, adviser) No Rust test names a criterion yet (`grep -rn 'AC:' crates` finds nothing). The only Rust test is `tests::version_is_semver` in `crates/dbtablesketch-core/src/lib.rs`, so the first real report has one test case; CI's `Results read:` line should show `1 rust`.
- (2026-12-10, adviser) cargo-nextest's JUnit: `<testsuite name="<crate>">` and `<testcase name="<module path>::<function>" classname="<crate>">` for unit tests, but a top-level function in an integration test file (`tests/foo.rs`) is reported with the bare function name (classname `<crate>::foo`). So the `::` rule in `resultSuite` misses some Rust tests; the report's file name is the reliable marker, as `performance-junit.xml` is for the performance suite (verify the exact attributes on the first CI report).
- (2026-12-10, adviser) Latest versions: `taiki-e/install-action` v2.90.19 (commit `b1bff72f9b577aab3eca17ec2d85fb5926c2c457`), cargo-nextest 0.9.152. Both Apache-2.0 or MIT, AGPL-compatible.
- (2026-12-10, adviser) nextest does not run doctests; the crate has none today, but the Linux job keeps `cargo test --doc --locked` so a future doctest still runs.

## Code

Files: `.config/nextest.toml` (new), `.github/workflows/ci.yml`, `scripts/acceptance.ts`, `scripts/acceptance.test.ts`.

1. `.config/nextest.toml` (new; nextest reads it from the workspace root):

   ```toml
   # The ci profile writes a JUnit report for the acceptance check (W3, W5):
   # target/nextest/ci/rust-junit.xml. Its file name places it in the rust suite.
   [profile.ci]
   fail-fast = false

   [profile.ci.junit]
   path = "rust-junit.xml"
   ```

2. `ci.yml`, `rust` job: replace the single `cargo test --locked` step with

   ```yaml
   - if: needs.changes.outputs.rust == 'true' && matrix.os != 'ubuntu-latest'
     run: cargo test --locked
   - if: needs.changes.outputs.rust == 'true' && matrix.os == 'ubuntu-latest'
     uses: taiki-e/install-action@b1bff72f9b577aab3eca17ec2d85fb5926c2c457 # v2.90.19
     with:
       tool: cargo-nextest@0.9.152
   - if: needs.changes.outputs.rust == 'true' && matrix.os == 'ubuntu-latest'
     name: Tests with a JUnit report (cargo-nextest), and the doctests
     run: |
       cargo nextest run --locked --profile ci --no-tests=pass
       cargo test --doc --locked
   # The JUnit report for the acceptance job; its file name marks it as the rust suite.
   - if: always() && needs.changes.outputs.rust == 'true' && matrix.os == 'ubuntu-latest'
     name: JUnit report for the acceptance check
     uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
     with:
       name: junit-rust
       path: target/nextest/ci/rust-junit.xml
       retention-days: 1
       if-no-files-found: ignore
   ```

   Copy the upload step's shape from the `performance` job's "JUnit report for the acceptance check".

3. `ci.yml`, `acceptance` job: `needs: [changes, rust, e2e, performance]`. Rename the download step to "Reports of the e2e shards, the performance job and the Linux rust job" and its `path` to `test-reports/artifacts` (it now holds more than Playwright); update its comment.

4. `scripts/acceptance.ts`, `resultSuite`: check the report file first, before the `file=` (Bun) rule:

   ```ts
   if (/(^|\/)rust-junit\.xml$/.test(reportFile)) {
     return "rust";
   }
   ```

   Keep the `::` rule as the fallback. Update the doc comment above `resultSuite` and `junitResults` to name `rust-junit.xml` (cargo-nextest, `.config/nextest.toml`).

5. `scripts/acceptance.test.ts`: tests named for DR-06 (copy the style of part 1's `junitResults` tests), for example
   - `DR-06.1 a cargo-nextest report is read as the rust suite`: a nextest-shaped XML with one unit test (`tests::version_is_semver`, classname `dbtablesketch-core`) and one bare integration test name (`opens_a_file`, classname `dbtablesketch-core::import`), read with `junitResults(xml, "test-reports/artifacts/junit-rust/rust-junit.xml")`; both get `suite: "rust"`.
   - `DR-06.1 a Rust test named by AC passes by its function name`: `rustTests` on a source with `// AC: TB-11.1` above `fn opens_a_file()`, then `criterionPassed` with that report is `true`; with the test case failed it is `false`; with no rust results but a Vitest result it is `null` (D3).

6. Local checks only: `bun test scripts/acceptance.test.ts scripts/ci/workflow-gates.test.ts`, `bun run check`. No local cargo needed (the part adds no Rust code); if you do run `cargo nextest` or `cargo test`, run `cargo clean` after.

7. After the push, open the `acceptance` job log on the commit and confirm `Results read:` lists `rust`; open the `rust (ubuntu-latest)` log and confirm the report was uploaded. Record both in Handoff, and the real report's `testcase` attributes if they differ from Known facts.

No job is added or renamed, so `sync-required-checks.ts` is not needed.

## Steps

1. `git pull` on `ci/acceptance-test-results`.
2. Follow the Code section.
3. Local checks: `bun test scripts/acceptance.test.ts scripts/ci/workflow-gates.test.ts`, `bun run check`.
4. Commit (`ci:[#514] ...`), push, wait for every check on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming DR-06.
- CI passes on the head commit, and the `acceptance` log shows the rust results.

## Review before ending

- `bun test scripts/ci/workflow-gates.test.ts` passes and no job-level `if` was added.
- Tick this part in README Status and rewrite README Handoff.
