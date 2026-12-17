# Part 5: the release starts the site build, axe and links, ready

## Goal

Once `release.yml` has uploaded a release's assets, it starts `website.yml` on `develop`, so `/download/` shows the new release with no new commit, checked by a workflow test (WS-07.6); axe finds no violations on `/download/` and the WS-10.1 link check covers it (WS-07.8). The CHANGELOG line, the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, D1 to D6 and any later decisions, Handoff: what part 4 left).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.6, WS-07.8 and WS-10.1; `docs/plans/07-site.md`, Deploys.
3. `.github/workflows/release.yml`: the `publish`, `verify` and `release passed` jobs (lines ~286 to 430), `permissions: {}` at the top.
4. `.github/workflows/website.yml`: `on:` (it has `workflow_dispatch`) and the `changes` job with its `deploy` step; `scripts/ci/changes.ts` (what a `workflow_dispatch` run decides about the site).
5. `scripts/release/release-workflows.test.ts` (`readWorkflow`, `stepsOf`, `stepNamed`: how a workflow step is tested).
6. `website/tests/e2e/site.spec.ts`, the `WS-10.1` test (line ~209) and its axe tests; `website/playwright.config.ts` (`fixtureSpecs`, the tags).

## Known facts

1. `publish` uploads the assets with `gh release upload --clobber` only when the run is not a dry run; `verify` downloads them back and checks them. After `verify` passes the release holds the manifest, so that is the moment to rebuild the site.
2. `website.yml` deploys only when the run is not a pull request and its ref is `refs/heads/develop`, so `gh workflow run website.yml --ref develop` from another workflow deploys; read `changes.ts` to make sure a `workflow_dispatch` run builds the site instead of skipping it as "no changes" (fix it there with a unit test if it skips).
3. A run started with the default `GITHUB_TOKEN` through `workflow_dispatch` does start another workflow (the exception to the token's no-trigger rule is `workflow_dispatch` and `repository_dispatch`); the job needs `actions: write`.
4. Every `release.yml` job is a required check (DR-05's D6 superseded); a new job must also be required: the adviser runs `bun scripts/ci/sync-required-checks.ts <pull request> --apply` after its checks pass, so name the new job in Handoff.
5. The WS-10.1 crawl runs on the main build only (the `chromium` project); the main build has no release today, so `/download/` is never crawled.

## Code

Files: `.github/workflows/release.yml`, `scripts/release/release-workflows.test.ts`, maybe `scripts/ci/changes.ts` and its test, `website/tests/e2e/site.spec.ts` or a new spec in `fixtureSpecs`, `website/tests/e2e/download-page.spec.ts`, `CHANGELOG.md`, this README.

1. `release.yml`: a new job `site` named `release site`, `needs: [changes, verify]`, `runs-on: ubuntu-latest`, `permissions: { actions: write }`; when the run is not a dry run, one step `Rebuild the site so /download/ shows this release` running `gh workflow run website.yml --ref develop --repo "$GITHUB_REPOSITORY"` with `GH_TOKEN: ${{ github.token }}`; on a dry run an `echo` saying nothing was published. Add it to `release passed`'s `needs`. A comment naming WS-07.6.
2. Workflow test in `release-workflows.test.ts`: `test("WS-07.6 a published release starts website.yml on develop once its assets are verified")`: the job needs `verify`, has only `actions: write`, its step runs `gh workflow run website.yml --ref develop`, is skipped on a dry run, and `release passed` needs it.
3. WS-10.1 covers `/download/`: run the crawl on the `with-release` build as well (move the crawl into a helper both specs call, or tag it to run on `chromium` and `with-release`), starting from the landing page so the Self-host link reaches `/download/`, plus `/download/` in the queue when the build has a release. The page's links to release assets point at GitHub, outside the site: keep them out of the crawl as the crawl treats other external links.
4. Axe: `WS-07.8 axe finds no violations on /download/ in light and dark` on `with-release`, copying the site's existing axe tests (the theme switch and `AxeBuilder`), with the Install with AI prompt and the binaries shown.
5. `CHANGELOG.md`, `[Unreleased]` > Added, one line for users: the website has a Download page for each release (the Docker command, the server binaries for each OS with their checksums, the visitor's OS first, an Install with AI prompt), and the landing page links it with a Self-host button once a release has a Docker image.
6. The pull request #821: rewrite its description (what WS-07 and WS-05.2 do, D1 to the last decision, that the deployed site shows none of it until the first release, the new job `release site`, a plain bullet test plan, no closing keywords for #285 or #283, no AI references), then `gh pr ready 821`.

## Steps


1. `git pull` on `feat/download-page`; `bun install` if `bun.lock` changed.
2. Follow the Code section; in `website/`: `bun test ./scripts ./lib`, `bun run typecheck`; at the root `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the WS-07.6 and WS-07.8 tests pass in CI and the pull request is ready for review and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
