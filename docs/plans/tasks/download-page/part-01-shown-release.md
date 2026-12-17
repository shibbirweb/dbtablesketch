# Part 1: the shown release, read and checked at build time

## Goal

Before `next build`, one step picks the release the site shows and checks it: while no stable release exists, the newest pre-release with a manifest; once a stable exists, the newest stable; never a draft (WS-07.2). It checks the release's `release-manifest.json` against its asset list and `SHA256SUMS` with DR-05's checks and fails the build on any difference; with no such release it writes `null`, so later parts make no page (WS-07.1, D1).

## Read first

1. This plan's README (Rules, Decisions D1 and D2).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.1 and WS-07.2.
3. `scripts/release/release-assets.ts`: `ReleaseManifest`, `ArchiveRecord`, `manifestProblems`, `parseSha256Sums`, `ReleaseAssetFile`, `releaseAssetProblems`, `releaseChannelOf`, the file name constants (`manifestFileName`, `sumsFileName`); `scripts/release/schemas/release-manifest.schema.json`.
4. `scripts/release/github-api.ts` (`fetchGitHubJson`: how the repository's scripts call the API and use `GITHUB_TOKEN`) and `scripts/release/release-decisions.ts` (look for an existing version comparison before writing one).
5. `website/package.json` (scripts), `website/scripts/sync-docs.ts` and `sync-docs.test.ts` (a build step and its test to copy the shape), `website/.gitignore` or the root `.gitignore`.

## Known facts

1. Checked 2026-12-17: no release exists yet, so the live build must write `null` and the site stays as it is.
2. `release-assets.ts` already checks everything WS-07.1 names: `releaseAssetProblems({ manifest, sha256Sums, files })` returns every disagreement between the manifest, `SHA256SUMS` and the asset files (`file_name`, `size`, `sha256`); an empty list means the release matches. The website imports it; it does not copy the checks.
3. GitHub's Releases API (`GET /repos/shibbirweb/dbtablesketch/releases?per_page=100`) answers each release with `tag_name`, `name`, `draft`, `prerelease`, `published_at`, `html_url` and `assets[]` (`name`, `size`, `browser_download_url`, and `digest` as `sha256:<hex>` on assets uploaded since 2025 (verify)). Drafts are only listed for a token with push access; skip them anyway.
4. The manifest's `docker_image` is `ghcr.io/shibbirweb/dbtablesketch:beta` for a beta and `:latest` for a stable (`dockerImageFor`), and `release_date` is its date; the page takes the image tag and date from the manifest (WS-07.3), the notes link from the release's `html_url`.
5. The website's unit tests run with `bun test ./scripts ./lib` in `website/`; `bun run build` and `bun run typecheck` start with `bun scripts/sync-docs.ts`.

## Code

Files: new `website/lib/download/shown-release.ts` and `shown-release.test.ts`, new `website/scripts/fetch-shown-release.ts` and `fetch-shown-release.test.ts`, new fixtures in `website/scripts/fixtures/releases/`, `website/package.json`, the `.gitignore` that covers `website/`, this README.

1. `website/lib/download/shown-release.ts` (pure, no I/O):
   ```
   export type GitHubReleaseAsset = { name: string; size: number; browser_download_url: string; digest?: string | null };
   export type GitHubRelease = { tag_name: string; draft: boolean; prerelease: boolean; published_at: string | null; html_url: string; assets: GitHubReleaseAsset[] };
   export type ShownRelease = {
     version: string; channel: "beta" | "stable"; releaseDate: string; notesUrl: string;
     dockerImage: string; dockerTag: string;          // from manifest.docker_image
     archives: (ArchiveRecord & { downloadUrl: string })[];
     sha256SumsUrl: string;
   };
   /** WS-07.2: newest stable with a manifest, else newest pre-release with one; drafts never. */
   export function pickShownRelease(releases: GitHubRelease[]): GitHubRelease | null
   /** WS-07.1: the page's data, or the problems that must fail the build. */
   export function shownReleaseFrom({ release, manifestText, sha256SumsText }): { shownRelease: ShownRelease } | { problems: string[] }
   ```
   - "Has a manifest": an asset named `release-manifest.json`. "Newest": by version (reuse a comparison from `release-decisions.ts` if there is one, else compare the tag's version numbers and treat a pre-release as older than its stable), not by list order.
   - `shownReleaseFrom`: parse the manifest JSON (a parse error is a problem), call `releaseAssetProblems` with `files` from the release's assets other than the manifest and `SHA256SUMS` themselves (as `releaseAssetProblems` expects: read it), each file's `sha256` from its `digest` when present, else from `SHA256SUMS` (so only the manifest-against-`SHA256SUMS` comparison applies; say so in a comment). Also a problem: the manifest's `version` is not the tag's. On no problems, build `ShownRelease` (`downloadUrl` from the asset's `browser_download_url`).
2. `website/scripts/fetch-shown-release.ts` (I/O, D1), run as `bun scripts/fetch-shown-release.ts`:
   - Releases from `SITE_RELEASES_FIXTURE` (a JSON file `{ releases: GitHubRelease[], assetTexts: Record<string, string> }`, keyed by download URL) or from the API (`GITHUB_TOKEN` as a bearer token when set) and the two assets' text from their download URLs.
   - Writes `website/lib/download/shown-release.generated.json`: `null` when `pickShownRelease` gives none; the `ShownRelease` when it checks out; with problems it prints each and exits 1 (WS-07.1).
   - A failed request: with `CI` set, exit 1; without, write `null` and warn (a laptop build offline).
   - Export the pieces the test needs (for example `readShownRelease({ fixturePath })`) and run only under `import.meta.main`.
3. `website/package.json`: `build`, `dev` and `typecheck` run `bun scripts/fetch-shown-release.ts` after `sync-docs.ts`. Git-ignore `shown-release.generated.json`, and have the step write `null` before anything else can fail, so `typecheck` and imports always find the file.
4. Fixtures in `website/scripts/fixtures/releases/` (small, hand-written; the hashes need not be real files, only consistent): `beta-with-manifest.json` (one beta `v0.1.0-beta.1` with five archives, `SHA256SUMS` and the manifest; this is what D2's `with-release` build uses later), `no-releases.json` (`{ "releases": [], "assetTexts": {} }`, D2's `without-release`), and the WS-07.2 cases.
5. Tests, `test("WS-07.1 ...")` and `test("WS-07.2 ...")`:
   - WS-07.2 (`shown-release.test.ts`): only pre-releases (the newest with a manifest is shown, one without is skipped), a stable with a newer beta (the stable is shown), drafts (never shown, even when newest), no releases (null).
   - WS-07.1: the matching fixture gives a `ShownRelease` with no file name written by hand (every name comes from the manifest); the manifest names an asset the release does not have (a problem naming it); a hash that differs from `SHA256SUMS` (a problem naming the file); `fetch-shown-release.test.ts` runs the step on `beta-with-manifest.json` and `no-releases.json` and reads the written file (`null` for none), and on a broken fixture expects exit 1 with the problem printed.

## Steps

1. `git pull` on `feat/download-page`; `bun install` if `bun.lock` changed.
2. Follow the Code section; in `website/`: `bun test ./scripts ./lib`, `bun run typecheck`; at the root `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the WS-07.1 and WS-07.2 unit tests pass in CI, the live site build still writes `null` (no release yet) and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on: the `ShownRelease` shape, the generated file's path, the fixture names).
