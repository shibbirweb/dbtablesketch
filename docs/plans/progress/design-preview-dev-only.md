# Design preview behind a build flag

Task: gate the editor's design preview (`/d/online-shop`,
`apps/web/src/lib/features/design-preview/`) with a build flag, so a build
can leave it out with none of its code in the bundle (#1). Maintenance
worktree `worktrees/design-preview-dev-only`, branch
`chore/design-preview-dev-only` from `develop` at `0ed476d`.

## Decisions

- Owner (2026-12-01): the preview stays until the owner confirms its
  deletion; it is the reference for what the real canvas still lacks. Its own
  code is unchanged.
- Owner, relayed by the adviser (2026-12-01, replaces the first prompt's
  "off by default"): the preview stays deployed on GitHub Pages until the
  first stable release (1.0.0). It is on by default in every build (dev
  server, Playwright, the Pages builds for the dev and beta channels), always
  off when `PUBLIC_APP_CHANNEL` is `stable` whatever the flag says, and
  `PUBLIC_DESIGN_PREVIEW=false` turns it off for any other build. No
  `docs/wiki` change and no CHANGELOG line (nothing changes for users now).
  The adviser records the "Before 1.0" step (set
  `PUBLIC_DESIGN_PREVIEW=false` for every Pages build in `website.yml`) in
  `PROGRESS.md` and `08-releases.md`.
- The start page shows the "Design preview with sample data" note and the
  Sample diagram section only when the build has the preview (both
  disappear with it).
- The check is a Bun test under `scripts/` that builds the app (about 10
  seconds a build), so it runs in the `js` job (`bun run test`) and in the
  `acceptance` job (script tests), which runs on every pull request with no
  path condition. No workflow change was needed.
- `en.ts` keeps the preview's messages (the other worktree owns that file),
  so strings such as "Sample diagram" stay in every bundle as unused message
  text; the check looks for text only the preview and its sample carry.

## Done

- `apps/web/vite.config.ts`: `hasDesignPreview()` reads `PUBLIC_APP_CHANNEL`
  and `PUBLIC_DESIGN_PREVIEW` and defines the compile-time constant
  `__HAS_DESIGN_PREVIEW__` (declared in `src/app.d.ts`).
- `features/diagrams/sample-diagrams.ts`: `sampleDiagrams` is empty without
  the preview, and `loadPreviewEditor` is a dynamic import of
  `preview-editor.svelte`, or undefined without the preview, so the import
  is removed with its branch. The constant is used in this `.ts` module
  because ESLint's `no-undef` does not know it in `.svelte` files.
- `routes/d/[id]/+page.svelte`: opens `PreviewEditor` through
  `loadPreviewEditor` only for the sample's id; without the preview,
  `/d/online-shop` is an unknown diagram id in the real editor.
- `routes/+page.svelte`: the note and the Sample diagram section render only
  when there is a sample.
- `apps/web/playwright.config.ts`: `PUBLIC_DESIGN_PREVIEW: "true"` in the
  webServer env, so the preview's tests keep their build if the default ever
  changes.
- `scripts/design-preview-flag.ts` and its test: `designPreviewTraces` looks
  in a build folder for file names with `design-preview` or
  `preview-editor`, the sample's text (`online-shop`, `Online shop`, the
  sample schema's "People who can sign in and order") and, in the client
  manifest (`.svelte-kit/output/client/.vite/manifest.json`), any module from
  `src/lib/features/design-preview/`. The test builds the app four ways:
  `PUBLIC_APP_CHANNEL=stable`, stable with `PUBLIC_DESIGN_PREVIEW=true`,
  `PUBLIC_DESIGN_PREVIEW=false` (no traces each time) and a default build
  (traces found), plus unit tests over small fixture builds and a test that
  each marker is still in the preview's or the sample list's source.
- How the output was checked by hand: `bun run build` in `apps/web` with
  the preview off, then `grep -rlE "online-shop|Online shop|People who can
  sign in and order|order_items" build` found nothing and the client
  manifest had no `design-preview` entry (build/_app/immutable 1.3 MB); with
  the preview on the same grep found two chunks and the manifest listed
  `src/lib/features/design-preview/preview-editor.svelte` as its own chunk
  (1.4 MB).
- `website/tests/e2e/site.spec.ts`: the WS-01.3 deep link tests create a
  diagram with New diagram and deep link to it, so they keep working after
  1.0; WS-01.1 checks the "Your diagrams" heading instead of the preview's
  note.
- `.github/CONTRIBUTING.md`: where the preview is and how the flag works.
- Adviser's request (2026-12-01): both Playwright configs read their port
  from `E2E_PORT` (app 4173, site 4174 by default) and never reuse a server
  already on the port (`reuseExistingServer: false`), so a worktree's run
  can no longer test another worktree's build; CONTRIBUTING says how to pick
  a port, and AGENTS.md's Tooling section has the rule (owner approved).
- Timing: `bun test scripts/design-preview-flag.test.ts` takes 38 seconds
  locally (four builds), under the adviser's one-minute bar, so all four
  builds stay.
- Suites run: app Playwright 129 passed (`E2E_PORT=4175`), site Playwright
  14 passed (`E2E_PORT=4176`), and the site again with
  `PUBLIC_DESIGN_PREVIEW=false`: 14 passed, so the deep link tests work
  without the preview.

## Left

- Watch CI on the pull request and fix failures on the branch; the adviser
  merges.

## Branch, pull request and CI

- Branch `chore/design-preview-dev-only`, pushed with the owner's approval
  (2026-12-01). Pull request #378 into `develop`:
  `chore:[#1] gate the design preview with a build flag`. The adviser
  reviewed it and asked for one comment fix in
  `apps/web/playwright.config.ts` (the earlier "development only" wording).
  CI on `3ee5c47` failed `js` and `acceptance` in one fixture test: Linux
  lists the build's files in another order than macOS, so
  `designPreviewTraces` now returns its list sorted (the four real build
  tests passed). CI runs on the new head.

## Update log

- 2026-12-01: flag, lazy preview route, sample list behind the flag, build
  check with tests, site deep link tests, CONTRIBUTING; scope changed to
  "on until 1.0, off for stable". `bun run check`, `bun run test`,
  `bun scripts/acceptance.ts` and `bun scripts/ci/links.ts` pass.
- 2026-12-01: `E2E_PORT` and no server reuse in both Playwright configs;
  app (129) and site (14, also 14 with the preview off) Playwright suites
  pass.
- 2026-12-01: AGENTS.md Tooling line on `E2E_PORT`; committed and pushed,
  pull request opened.
- 2026-12-01: #378 opened; reworded the Playwright config's design preview
  comment for the "every build but stable, until 1.0" rule (adviser review).
- 2026-12-01: `designPreviewTraces` returns a sorted list, so the fixture
  test passes whatever order the file system lists files in.
