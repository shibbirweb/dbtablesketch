# Part 6: the size budget and the CHANGELOG line

## Goal

`performance-budgets.json` gains a `docker` block with `compressedBytes` set from the first real `linux/amd64` image plus about 10%, and `docker.yml` fails when the image's compressed size is over it (SV-02.9); the `CHANGELOG.md` line. Not the pull request ready: part 4 runs after this part and marks it ready (D13).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-02.9; `performance-budgets.json` and the script that reads it for the WebAssembly sizes (as the pattern).
3. `.github/workflows/docker.yml`, the `image` job (`docker image`), its step "Report the image's size"; `scripts/ci/docker-image-checks.ts` (CLI shape and `CheckResult` output); `scripts/ci/docker-workflow.test.ts`; `scripts/bundle-size.ts` (lines 140 to 210: budget type, `...Problems` function, the CLI reading `performance-budgets.json`) and `scripts/performance-budgets.test.ts`.

## Known facts

1. The CHANGELOG line says only what a user can do once an image is published (the image exists from the first release after this merges): run DBTableSketch with Docker, one volume, port 8080, every feature.
2. The amd64 image measured by `docker save dbtablesketch:check | gzip | wc -c` (gzip's default level 6): 16,188,334 bytes on part 3's run, 16,189,945 bytes on run 49784465961 (part 5's head). Unpacked 43,580,493 bytes.
3. The budget rule is the one `performance-budgets.json`'s `$comment` gives for `bundle` and `wasm`: the size measured on CI when the budget is set, plus about 10%, rounded up to the next 10 kB. The measurement method changes in this part (gzip level 9 in Bun, see Code), so set the budget from this part's own CI run: push once with a provisional `17810000` (16,189,945 x 1.1 rounded up; level 9 is never larger than level 6), read the printed level-9 size in the `docker image` log, then set the real budget and push again.
4. The `docker image` job is skipped when a publish workflow calls `docker.yml` (D11 b), so the release jobs never run the size check, as part 5's Handoff says.
5. Part 4 has not run yet; it waits for the `server-saving` task (D10, D13). Do not touch the smoke spec or `gh pr ready`.

## Code

1. New `scripts/ci/docker-image-size.ts` (pattern: `docker-image-checks.ts`'s header comment, `parseArgs` CLI and exit codes; `bundle-size.ts`'s budget reading):
   ```
   // usage: bun scripts/ci/docker-image-size.ts <image>
   export type DockerBudget = { compressedBytes: number };
   export function dockerSizeProblems(compressedBytes, budget): string[]
     // [] within budget; else ["Image: <n> bytes gzip, over its budget of <b> bytes"]
   export async function compressedImageBytes(image): Promise<number>
     // Bun.spawn(["docker", "save", image]) stdout piped through
     // node:zlib createGzip({ level: 9 }), counting bytes; throws on a nonzero exit
   main (import.meta.main): read performance-budgets.json from the repository root
     (join(import.meta.dir, "..", "..")), print "Image: <n> bytes gzip (budget <b>)",
     print each problem, exit 1 when any
   ```
2. New `scripts/ci/docker-image-size.test.ts`: `test("SV-02.9 ...")` for `dockerSizeProblems` at, under and over the budget; and a test that `performance-budgets.json` has `docker.compressedBytes` as a positive number.
3. `performance-budgets.json`: add `"docker": { "compressedBytes": <n> }` after `wasm`, and a sentence to `$comment`: `docker: SV-02.9, the linux/amd64 server image as \`docker save\` writes it, gzip at level 9 (scripts/ci/docker-image-size.ts, the docker image job); compressedBytes is set by the same rule as bundle.`
4. `scripts/performance-budgets.test.ts`: add `"docker"` to the group list in the PF-03.2 test, and `scripts/ci/docker-image-size.ts` to `readers`.
5. `.github/workflows/docker.yml`, `image` job: replace the step "Report the image's size" with "Check the image's size against its budget" running `bun scripts/ci/docker-image-size.ts dbtablesketch:check` (keep the unpacked size echo before it). Add a case to `scripts/ci/docker-workflow.test.ts` (`SV-02.9 the docker image job checks the image's size`) that finds the step in the `image` job and that it is gated like its neighbours on `needs.changes.outputs.docker == 'true'`.
6. `scripts/ci/changes.ts`: add `scripts/ci/docker-image-size.ts` and `performance-budgets.json` to the `docker` area (D9), and its test's expectation if it lists the paths.
7. `CHANGELOG.md`, under `## [Unreleased]` / `### Added`, as the first bullet: `- DBTableSketch runs as a Docker image for amd64 and arm64: one container with every feature, port 8080 and one volume at \`/data\` for the database, running as a non-root user with a built-in health check. Each release publishes it as `ghcr.io/shibbirweb/dbtablesketch`, tagged with its version.` (`imageName` in `scripts/release/docker-tags.ts`.)

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.9 tests pass in CI, the `docker image` log prints the size under the final budget, and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
