# Part 1: the release assets script

## Goal

One tested script, `scripts/release/release-assets.ts`, holds everything the release workflow decides about its files: the five targets with their runners (D1), each archive's name, packing an archive with the binary, `LICENSE` and `README.md`, the `SHA256SUMS` text, the `release-manifest.json` with its JSON schema (D3), and the check that a tag's version equals the repository's (DR-05.1 names, DR-05.3, DR-05.4 format, DR-05.6).

## Read first

1. This plan's README (Rules, Decisions D1 to D3).
2. `docs/plans/acceptance/08-distribution-website.md`, DR-05 (and WS-07.1 to WS-07.4, which read the manifest later).
3. `scripts/release/release.ts` (how a release command line is laid out), `scripts/release/docker-tags.ts` and its test (a small pure module with its CLI, the pattern to copy), `scripts/version.ts` (`parseVersion`, `workspaceVersion`).
4. `scripts/ci/schemas.ts` (how `ajv` and `ajv-formats` are used).

## Known facts

1. Checked 2026-12-17: versions are `X.Y.Z` (stable) and `X.Y.Z-beta.N` (beta); tags are `v<version>`; `workspaceVersion(cargoToml)` reads the repository's version from the root `Cargo.toml`.
2. `ajv` and `ajv-formats` are root dev dependencies already. To pack, prefer the system `tar` (on every runner; Windows' bsdtar `tar.exe` writes a zip with `-a -c -f name.zip`) over a new dependency; a dependency only if AGPL-compatible and pinned. Record the choice as a Decision.
3. The runner labels change over time: look up GitHub's current hosted runner list (`curl` the docs page into `~/prefetch/dbtablesketch/release-build/`) for the Intel macOS label and the Linux ARM label, and record them in D1's place in Decisions (as a new D4).

## Code

Files: new `scripts/release/release-assets.ts`, `scripts/release/release-assets.test.ts`, `scripts/release/schemas/release-manifest.schema.json`, this README.

1. `release-assets.ts`, pure functions first:
   ```
   export type ReleaseTarget = { target: string; os: "linux" | "macos" | "windows"; architecture: "x86_64" | "aarch64"; runner: string; archiveFormat: "tar.gz" | "zip"; binaryName: string };
   export const releaseTargets: readonly ReleaseTarget[]          // the five of DR-05.1, runners from D1/D4
   export function archiveFileName(version, target): string        // dbtablesketch-<version>-<target>.tar.gz | .zip
   export function tagVersionProblem(tag, repositoryVersion): string | null   // DR-05.3: "v" + version must equal the tag
   export type ArchiveRecord = { file_name; size; sha256; target; os; architecture }
   export function sha256SumsText(files: { file_name; sha256 }[]): string     // "<sha256>  <file_name>\n" per file, sorted by name, the format `sha256sum -c` reads
   export function releaseManifest({ version, channel, releaseDate, archives }): ReleaseManifest   // docker_image "ghcr.io/shibbirweb/dbtablesketch:<beta|latest>"
   export function manifestProblems(manifest: unknown): string[]    // ajv against the schema
   ```
   then the I/O and the CLI (`import.meta.main` only):
   ```
   bun scripts/release/release-assets.ts targets                      -> JSON for a workflow matrix ({ include: [...] })
   bun scripts/release/release-assets.ts check-tag <tag>              -> exit 1 with the problem
   bun scripts/release/release-assets.ts pack <target> <binary> <out-folder> --version <v>   -> the archive (binary, LICENSE, README.md at its top), prints its path
   bun scripts/release/release-assets.ts sums <folder>                -> writes SHA256SUMS for every other file in it
   bun scripts/release/release-assets.ts manifest <folder> --version <v> --channel <beta|stable> --date <YYYY-MM-DD>   -> writes release-manifest.json, checked against the schema before writing
   ```
2. `schemas/release-manifest.schema.json` (draft 2020-12, `additionalProperties: false`, `channel` enum, `sha256` 64 hex characters, `size` integer above 0, `release_date` `format: date`, `archives` `minItems: 5`).
3. `release-assets.test.ts` (`bun test`):
   - `test("DR-05.1 every target has its archive name for a beta and a stable version")`: all five targets, both versions, `.zip` only for Windows, exactly the five target triples of the criterion.
   - `test("DR-05.1 pack puts the binary, LICENSE and README.md in the archive")`: pack a tiny fake binary into a temp folder under `~/prefetch/dbtablesketch/release-build/` (or `os.tmpdir()` cleaned up), list it with `tar -tzf` (or unzip listing) and find the three entries.
   - `test("DR-05.3 a tag whose version differs from the repository's is a problem")`: `v0.2.0` vs `0.2.0` none; `v0.2.1` vs `0.2.0`, `0.2.0` without `v`, and `v0.2.0-beta.1` vs `0.2.0` each a problem.
   - `test("DR-05.4 SHA256SUMS has one line per file in the format sha256sum reads")`: two-space separator, sorted, ends with a newline, and (where `sha256sum` or `shasum -a 256` is on the machine) `-c` passes on real files.
   - `test("DR-05.6 the manifest lists every archive and passes its schema")`, plus a manifest missing an archive's `sha256` or with channel `edge` failing `manifestProblems`, and the `docker_image` tag `beta` for a beta and `latest` for a stable.

## Steps

1. `git pull` on `feat/release-build`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/release`, `bun run check`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DR-05.1, DR-05.3, DR-05.4 and DR-05.6 script tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
