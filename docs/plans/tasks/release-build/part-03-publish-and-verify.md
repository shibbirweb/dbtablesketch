# Part 3: publish, checksums, attestations and verify

## Goal

The publish jobs of `release.yml`: upload every archive, `SHA256SUMS` and `release-manifest.json` to the release (replacing assets of the same name, never creating a release), attest the build provenance of every archive and of the Docker image, then a verify job downloads every asset, runs `sha256sum -c SHA256SUMS`, checks the manifest's files, sizes and hashes against the release and runs `gh attestation verify` for one archive and the image; every publish job needs every build and smoke test job and only publish jobs log in (DR-05.4, DR-05.5, DR-05.6, DR-05.8, DR-05.9).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/08-distribution-website.md`, DR-05.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Nothing is published from this branch (Rules); the publish half is proven by the workflow tests and the dry run.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/release-build`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/release`, `bun run check`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the workflow tests for DR-05.4, DR-05.5, DR-05.8 and DR-05.9 pass, the dry run still publishes nothing and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
