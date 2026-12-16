# Part 4: the publish workflows call release.yml, and the pull request ready

## Goal

Publish beta and Publish stable call `release.yml` for their new release, built from the tag's commit, and `release.yml` calls `docker.yml` for the image tags of SV-02.2 so the image push also needs every build and smoke test; a run by hand for an existing tag rebuilds and replaces its assets; the workflow tests; the CHANGELOG line; the pull request description and `gh pr ready` (DR-05.7, DR-05.8).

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

- When the DR-05.7 and DR-05.8 workflow tests pass, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
