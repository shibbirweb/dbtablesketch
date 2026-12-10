# Part 1: Final address and own scripts

## Goal

`website live` tests the address the deployed site's redirects end at (so the tests' stored first-visit answer belongs to the origin the browser lands on), and the PG-10.1 script check looks only at scripts from the site's own origin. Then every check passes and the pull request is ready.

## Read first

- `README.md` (rules, D3).
- `.github/workflows/website.yml` lines 150 to 168 (the live job's wait and test steps).
- `website/tests/e2e/pages-app-deploy.spec.ts` lines 1 to 22.

## Known facts

- Checked 2026-12-10 on `56b02b8`: `website.yml:150` to `:162` is the step "Wait until the deployed site answers" (a `curl --silent --fail --location` loop on `SITE_URL`, from `needs.deploy.outputs.page_url`); `:163` to `:168` is "Test the live site" with the same `SITE_URL`.
- `website/playwright.config.ts:18` exports `siteOrigin` (`siteUrl.origin`, from `SITE_URL` when set).
- `scripts/ci/website-workflow.test.ts:47` checks the live job has steps that `use` an action or run `bun`; the wait step stays a shell loop.

## Code

- `.github/workflows/website.yml`, the wait step: add `id: live_site`, rename it `Wait until the deployed site answers and find its final address`, and replace its `run` with:

  ```bash
  # Pages reports http://shibbir.me/dbtablesketch/ and the site redirects to https. The tests'
  # stored first-visit answer belongs to one origin, so they test the address the redirects end at.
  for attempt in $(seq 1 30); do
    if final_url=$(curl --silent --fail --location --output /dev/null --write-out '%{url_effective}' "$SITE_URL"); then
      echo "Testing $final_url"
      echo "url=$final_url" >> "$GITHUB_OUTPUT"
      exit 0
    fi
    sleep 10
  done
  echo "::error::$SITE_URL did not answer within five minutes"
  exit 1
  ```

  In "Test the live site", set `SITE_URL: ${{ steps.live_site.outputs.url }}`. The wait step keeps `SITE_URL: ${{ needs.deploy.outputs.page_url }}`.
- `website/tests/e2e/pages-app-deploy.spec.ts`, the first test: import `siteOrigin` next to `basePath` from `../../playwright.config`; in the request handler collect only same-origin scripts:

  ```ts
  page.on("request", (request) => {
    const requestUrl = new URL(request.url());
    // Scripts the host adds from elsewhere (the custom domain's analytics) are not the app's code.
    if (request.resourceType() === "script" && requestUrl.origin === siteOrigin) {
      scriptPaths.push(requestUrl.pathname);
    }
  });
  ```

  The rest of the test stays as it is.
- Pattern to copy: `website.yml:24` to `:57` (`changes` job, a step with `id` writing to `$GITHUB_OUTPUT`).
- Local checks: `bun test scripts/ci/website-workflow.test.ts scripts/ci/workflow-gates.test.ts`, `bun run check`.

## Steps

1. `git pull` on `fix/website-live-fix`.
2. Follow the Code section; run the local checks.
3. Tick this part in Status and rewrite Handoff, commit (`fix:[#503] test the live site at its final address and only its own scripts`), push, wait for every check (`gh pr checks 505 --watch`, CodeQL too) and fix what this part broke.
4. Write the pull request description (summary: the two causes from D3 and the two fixes; test plan as plain bullets, including "website live passes on the merge commit (checked by the adviser after the merge)"; `Part of #503`, not `Closes`), then `gh pr ready 505`.

## Done when

- Every check on the head commit passes, `website build` included; the pull request is ready.

## Review before ending

- `git diff origin/develop -- .github website` shows only the two edits above.
- Tick this part in README Status and rewrite README Handoff.
