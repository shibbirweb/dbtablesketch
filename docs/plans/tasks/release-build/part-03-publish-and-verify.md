# Part 3: publish, checksums, attestations and verify

## Goal

The publish jobs of `release.yml`: upload every archive, `SHA256SUMS` and `release-manifest.json` to the release (replacing assets of the same name, never creating a release), attest the build provenance of every archive and of the Docker image, then a verify job downloads every asset, runs `sha256sum -c SHA256SUMS`, checks the manifest's files, sizes and hashes against the release and runs `gh attestation verify` for one archive and the image; every publish job needs every build and smoke test job and only publish jobs log in (DR-05.4, DR-05.5, DR-05.6, DR-05.8, DR-05.9).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, DR-05.
3. `.github/workflows/release.yml` (part 2's jobs and the plan outputs), `scripts/release/release-assets.ts` (`manifest`, `sums`, `manifestProblems`), `scripts/release/release-workflows.test.ts` (the DR-05.9 and DR-04.1 tests part 2 left, see Handoff), `scripts/ci/workflow-gates.ts` (why no job-level `if`, D7).
4. `.github/workflows/docker.yml`: the `release` jobs (push by digest) and `release-manifest` (`docker release manifest`: `imagetools create` makes the multi-architecture image).

## Known facts

1. Nothing is published from this branch (Rules); the publish half is proven by the workflow tests and the dry run.
2. Checked 2026-12-17: a job cannot be skipped by a job-level `if` (D7), so the publish and verify jobs always run and guard their publishing steps with `if: needs.changes.outputs.is_dry_run != 'true'`; on a dry run they still write the manifest and `SHA256SUMS` from the five archives, so the pull request proves those steps.
3. Build provenance: `actions/attest-build-provenance` (pin the current release by its full commit hash, version in a comment, after reading its README for the inputs: `subject-path` for files; `subject-name`, `subject-digest` and `push-to-registry` for an image) needs `id-token: write` and `attestations: write` (and `packages: write` to push an image's attestation). `gh attestation verify <file> --repo shibbirweb/dbtablesketch` and `gh attestation verify oci://ghcr.io/shibbirweb/dbtablesketch:<version> --repo ...` check them.
4. The image push moves into `release.yml` in part 4 (it calls `docker.yml`); here `docker.yml`'s `release-manifest` job attests the image it makes, and the verify job's image check is written but only runs once part 4 has wired the call (say so in Handoff).

## Code

Files: `.github/workflows/release.yml`, `.github/workflows/docker.yml` (the image attestation only), `scripts/release/release-assets.ts` and its test, `scripts/release/release-workflows.test.ts`, this README.

1. `release-assets.ts`: a pure `releaseAssetProblems({ manifest, sha256Sums, files })` (`files`: each downloaded asset's name, size and SHA-256): every archive the manifest names is in the files with the manifest's size, and its hash equals the line `SHA256SUMS` gives; `SHA256SUMS` names every other asset; nothing missing or extra. CLI `verify <folder>` reads the downloaded folder and exits 1 listing the problems. Tests: `test("DR-05.6 the verify check finds a missing, resized or changed archive")` and a passing case.
2. `release.yml`, job `publish` (`release publish`), `needs: [changes, app, build]`, `permissions: contents: write, id-token: write, attestations: write` (only this job and `verify` get any write):
   - always: download every `release-archive-*` into one folder (`merge-multiple: true`), `release-assets.ts manifest <folder> --version --channel --date <UTC today>`, then `sums <folder>` (DR-05.4: the manifest is listed in `SHA256SUMS` too), upload the folder as `release-assets` (one day on a dry run).
   - only when not a dry run: `actions/attest-build-provenance` with `subject-path` for the five archives (DR-05.5); then `gh release upload "$RELEASE_TAG" <folder>/* --clobber` with `GH_TOKEN` (DR-05.8: replaces assets of the same names and never creates a release; it fails when the release does not exist).
3. Job `verify` (`release verify`), `needs: [changes, publish]`, `permissions: contents: read, id-token: write, attestations: read` (or what `gh attestation verify` needs): only when not a dry run, `gh release download "$RELEASE_TAG" -D <folder>`, `sha256sum -c SHA256SUMS` in it (DR-05.4), `release-assets.ts verify <folder>` (DR-05.6), `gh attestation verify` for the `x86_64-unknown-linux-musl` archive and, guarded by an input or output that part 4 sets once the image is pushed in the same run, for `oci://ghcr.io/shibbirweb/dbtablesketch:<version>` (DR-05.5). On a dry run it prints that nothing was published.
4. `passed.needs` gains `publish` and `verify`.
5. `docker.yml` `release-manifest`: after `imagetools create`, read the multi-architecture image's digest (`docker buildx imagetools inspect --format '{{json .Manifest}}'` or the `--raw` digest) and run `actions/attest-build-provenance` with `subject-name: ghcr.io/shibbirweb/dbtablesketch`, `subject-digest`, `push-to-registry: true`, only on a real release (the job's existing not-dry-run guard); the job gains `id-token: write` and `attestations: write`.
6. `release-workflows.test.ts`:
   - `DR-05.8 nothing is published from a failed build`: `publish` needs `changes`, `app` and `build`; `verify` needs `publish`; the upload uses `gh release upload` with `--clobber` and no step runs `gh release create`.
   - `DR-05.9` narrowed: write permissions only on `publish` and `verify` (in `release.yml`) and on `docker.yml`'s release jobs; every attest, upload, download-from-release and login step has the not-dry-run guard.
   - `DR-05.4 SHA256SUMS is written after the manifest and checked after the upload`; `DR-05.5 the archives and the image are attested and verified` (the attest steps' subjects, the verify steps).
   - The DR-04.1 permissions test lists the new jobs.
7. CI jobs added: `release publish`, `release verify`. Say so in Handoff.

## Steps

1. `git pull` on `feat/release-build`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/release`, `bun run check`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the workflow tests for DR-05.4, DR-05.5, DR-05.8 and DR-05.9 pass, the dry run still publishes nothing and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
