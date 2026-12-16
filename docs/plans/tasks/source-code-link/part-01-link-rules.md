# Part 1: the build's commit and the link rule

## Goal

Both builds know the commit they were built from, and one rule in TypeScript and one in Rust turn the version, channel and commit into the source link: `tree/v<version>` for a release build, `tree/<commit>` otherwise, the repository root with no known commit (D2), covered by the same unit cases in both (SV-09.1).

## Read first

1. This plan's README (Rules, Decisions D1 and D2).
2. `docs/plans/acceptance/07-platform.md`, SV-09.
3. `apps/web/src/lib/app-info.ts`, `apps/web/vite.config.ts` (the `define` block, `appPackage`), `apps/web/src/app.d.ts`, `apps/web/src/lib/features/diagrams/saved-time.test.ts` (a small Vitest file to copy the shape).
4. `crates/dbtablesketch-server/src/features/update_check/build.rs` (`RunningBuild`, `running_build`, `BuildChannel`), `tests/common/mod.rs` (`stable_build`), `src/features/update_check/source.rs` (one more `RunningBuild { .. }`).
5. `Dockerfile` (build stage: the `build:server` and cargo steps; runtime stage: `ARG REVISION`), `.github/workflows/docker.yml` (the three `build-args:` blocks).

## Known facts

1. Checked when drafted: `apps/web/src/lib/app-info.ts` has `sourceCodeUrl` as the repository root and `appVersion`, `appChannel` from `__APP_VERSION__`, `__APP_CHANNEL__` defined in `apps/web/vite.config.ts`; the server's `features/update_check/build.rs` has `running_build()` with the channel from `DBTABLESKETCH_CHANNEL`.
2. The `Dockerfile` has `ARG REVISION=unknown` only in the runtime stage (the OCI label); `docker.yml` passes `REVISION=${{ github.sha }}`. `.dockerignore` leaves out `.git`, so the image build cannot ask git.
3. Checked 2026-12-17: `website.yml` checks out with `fetch-depth: 0` (tags are there), `ci.yml`'s `build:server` step uses the default shallow checkout (HEAD's commit, no tags: a commit link, which is right for a pull request); `docker.yml` passes `REVISION=${{ github.sha }}`-like values in all three `build-args:` blocks, and its two release jobs (lines about 254 and 294) know `release_version`.
4. The DR-05 task (`feat/release-build`, in parallel) will pass the same two values for the binaries in `release.yml`; say in Handoff which variables it must set.

## Code

Files: new `apps/web/src/lib/source-code-link.ts` and `source-code-link.test.ts`, `apps/web/src/lib/app-info.ts`, `apps/web/vite.config.ts`, `apps/web/src/app.d.ts`, `crates/dbtablesketch-server/src/features/update_check/build.rs`, `tests/common/mod.rs`, `src/features/update_check/source.rs`, `Dockerfile`, `.github/workflows/docker.yml`, this README.

1. `source-code-link.ts` (pure):
   ```
   export const repositoryUrl = "https://github.com/shibbirweb/dbtablesketch";
   export type SourceBuild = { version: string; channel: string; commit: string; releaseTag: string };
   /** SV-09.1, D2 */
   export function sourceCodeLinkFor(build: SourceBuild): string
     releaseTag === `v${version}` && (channel === "stable" || channel === "beta") -> `${repositoryUrl}/tree/v${version}`
     /^[0-9a-f]{40}$/.test(commit)                                                  -> `${repositoryUrl}/tree/${commit}`
     else                                                                            -> repositoryUrl
   ```
   `source-code-link.test.ts`: `test("SV-09.1 ...")` for a stable release build, a beta release build, a development build (commit link), a `beta` build on a commit without the tag (the Pages case: commit link), a release tag for another version (commit link), no or an invalid commit such as `unknown` (repository root).
2. `vite.config.ts`: a small `buildSourceValues()` that reads `PUBLIC_APP_COMMIT` and `PUBLIC_APP_RELEASE_TAG`, and when unset asks git (`execFileSync("git", ["rev-parse", "HEAD"])`, `execFileSync("git", ["tag", "--points-at", "HEAD"])` keeping only `v${appPackage.version}`), each in a `try` that falls back to `""` (no git, not a repository). `define`: `__APP_COMMIT__`, `__APP_RELEASE_TAG__`. `app.d.ts` declares both. `app-info.ts`: `appCommit`, `appReleaseTag`, and `sourceCodeUrl = sourceCodeLinkFor({ version: appVersion, channel: appChannel, commit: appCommit, releaseTag: appReleaseTag })`; re-export `repositoryUrl` if anything needs the root. The About dialog and the start page already use `sourceCodeUrl`, so the static build links the exact source from here on (part 3 adds the tests and the server pages).
3. `build.rs`: `RunningBuild` gains `commit: Option<String>` and `release_tag: Option<String>`; `running_build()` fills them from `option_env!("DBTABLESKETCH_COMMIT")` (kept only when 40 lowercase hex characters) and `option_env!("DBTABLESKETCH_RELEASE_TAG")` (kept only when not empty); `pub const REPOSITORY_URL` and `pub fn source_code_link(&self) -> String` with the same three cases as the TypeScript. Tests in `build.rs` with `// AC: SV-09.1` above each, the same cases as the Vitest file. `stable_build` and `source.rs`'s `RunningBuild` gain `commit: None, release_tag: None` (or a helper).
4. `Dockerfile`: in the build stage `ARG REVISION=unknown` and `ARG RELEASE_TAG=` (keep the runtime stage's `ARG REVISION` for the label), `PUBLIC_APP_COMMIT="$REVISION" PUBLIC_APP_RELEASE_TAG="$RELEASE_TAG"` on the `build:server` step and `DBTABLESKETCH_COMMIT="$REVISION" DBTABLESKETCH_RELEASE_TAG="$RELEASE_TAG"` on the cargo step (beside `DBTABLESKETCH_CHANNEL`). `docker.yml`: the two release jobs' `build-args` add `RELEASE_TAG=v${{ needs.changes.outputs.release_version }}`; the pull request job adds nothing (a commit link). `docker-image-checks.ts` needs no change.
5. No page shows anything new yet beyond the exact link in the existing two places; no CHANGELOG line (part 3).

## Steps

1. `git pull` on `feat/source-code-link`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-09.1 unit tests (Vitest and Rust: a stable, a beta, a development build and no commit) pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
