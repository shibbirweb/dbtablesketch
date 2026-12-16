# Part 1: Allow the analytics beacon

## Goal

WS-02.2's second test passes on the live site, where Cloudflare injects its Web Analytics beacon, and still fails for any other site's request or script and for any cookie. Then every check passes and the pull request is ready.

## Read first

- `README.md` (rules, D2).
- `docs/plans/acceptance/08-distribution-website.md`, WS-02.2 only (line 89).
- `website/tests/e2e/landing-page.spec.ts` lines 1 to 35 and 86 to 117.

## Known facts

- Checked 2026-12-16 on `9ea0e53`: the live run's only other-site request was `https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092` (a script). The beacon reports to `/cdn-cgi/rum` on the site's own origin or on `https://cloudflareinsights.com/cdn-cgi/rum` (verify in Cloudflare's Web Analytics docs and record the source in Handoff); it sets no cookies.
- `isSiteUrl` (line 31) is true for `data:` URLs and the site's own origin (`siteOrigin` from `website/playwright.config.ts`). Lines 102 and 115 filter requests and resource URLs with it; line 103 checks `context.cookies()` is empty.

## Code

- `website/tests/e2e/landing-page.spec.ts`: below `isSiteUrl`, add

  ```ts
  /**
   * The host's analytics on the live site (WS-02.2, owner 2026-12-16): Cloudflare injects its Web
   * Analytics beacon, which reports without cookies. Only its script and report addresses pass.
   */
  function isHostAnalyticsUrl(resourceUrl: string): boolean {
    const url = new URL(resourceUrl);
    return (
      (url.origin === "https://static.cloudflareinsights.com" && url.pathname.startsWith("/beacon.min.js")) ||
      (url.origin === "https://cloudflareinsights.com" && url.pathname.startsWith("/cdn-cgi/rum"))
    );
  }
  ```

  and filter both lists with `!isSiteUrl(...) && !isHostAnalyticsUrl(...)`. Rename the test to `WS-02.2 the landing page loads nothing from other sites but the host's analytics and sets no cookies`. The cookies check stays as it is.
- A unit check of the allowance is not needed: the function is three comparisons; the live run proves it.

## Steps

1. `git pull` on `fix/website-analytics`.
2. Follow the Code section; `bun run check` (format, lint, types). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke. Write the pull request description (what changes, WS-02.2 reworded, a test plan as plain bullets: the `website` job passes; `website live` on `develop` after the merge) and run `gh pr ready <n>`.

## Done when

- When the WS-02.2 tests pass in the `website` job and every check on the head commit passes.

## Review before ending

- Only Cloudflare Web Analytics URLs are allowed; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the adviser checks after the merge: `website live` on `develop`).
