# Part 2: the /download/ page: Docker and the binaries

## Goal

`/download/` exists only when the shown release does: the version, release date and a link to its notes; the Docker command first with its tag from the manifest, a Copy button that puts exactly that command on the clipboard, and `http://localhost:8080` to open (WS-07.3); then one entry per archive grouped by OS with file name, size, download link and SHA-256, one link to `SHA256SUMS` with the check command for each OS and the command that starts the binary (WS-07.4). D2's fixture builds join the website's Playwright.

## Read first

1. This plan's README (Rules, D1, D2, Handoff: what part 1 left: `ShownRelease`, the generated file, the fixtures).
2. `docs/plans/acceptance/08-distribution-website.md`, WS-07.3 and WS-07.4.
3. `website/lib/download/shown-release.ts` (the types only).
4. `website/app/changelog/page.tsx` and `layout.tsx` (a page in the site's `HomeLayout` with the footer: the pattern to copy), `website/next.config.mjs`.
5. `website/playwright.config.ts`, `scripts/build-pages-site.ts`, `website/scripts/serve-pages-site.ts` (its header), the first test of `website/tests/e2e/site.spec.ts`.
6. `scripts/release/release-assets.ts` lines 60 to 130 (`releaseTargets`: `os`, `architecture`, `archiveFormat`, `binaryName`).

## Known facts

1. Archives (DR-05.1): `dbtablesketch-<version>-<target>.tar.gz` for Linux (x86_64, aarch64, musl) and macOS (x86_64, aarch64), `.zip` for Windows x86_64; each holds the binary (`dbtablesketch`, or `dbtablesketch.exe`), `LICENSE` and `README.md` at its top. The manifest's `archives[]` carry `file_name`, `size`, `sha256`, `target`, `os` (`linux`, `macos`, `windows`) and `architecture`.
2. The binary starts with no arguments and keeps its data in `data` in the working folder (`DBTABLESKETCH_DATA_DIR`, `config.rs` line ~118); the smoke test runs it so. Its default port: read `config.rs` (8080 expected, verify) and show the address it really uses.
3. `next.config.mjs` is a static export with `trailingSlash: true`; a page folder `app/download/` would always be exported, so "no page without a release" needs a choice (Code 2).
4. The website's Playwright starts one web server that runs `scripts/build-pages-site.ts` (the website, then the app copied into `out/app`) and serves `out` under `/dbtablesketch`; the `website live` job runs the same specs against the live site with `SITE_URL` and no web server. Next writes into `website/.next` and `website/out`, so two builds must not run at the same time.

## Code

Files: new `website/lib/download/download-commands.ts` and its test, new `website/app/download/` (page and layout), new `website/components/download/` (the Docker block with Copy, the binaries list), new `website/scripts/build-fixture-sites.ts` (or the name you choose) and its test, `website/playwright.config.ts`, `website/package.json`, new `website/tests/e2e/download-page.spec.ts`, this README.

1. `download-commands.ts` (pure; the one source of every command the site shows, so part 3's prompt and part 4's quick start reuse it):
   - `dockerRunCommand(release)`: `docker run -d -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/shibbirweb/dbtablesketch:<dockerTag>`; `serverAddress = "http://localhost:8080"` (the port from Known fact 2).
   - `checksumCommand(os, fileName)`: macOS `shasum -a 256 -c SHA256SUMS --ignore-missing`, Linux `sha256sum -c SHA256SUMS --ignore-missing`, Windows `(Get-FileHash .\<file>).Hash` with a sentence saying to compare it with the file's line in `SHA256SUMS` (PowerShell has no `-c`).
   - `extractAndStartCommands(archive)`: `tar -xzf <file>` then `./dbtablesketch` for `tar.gz`; `tar -xf <file>` then `.\dbtablesketch.exe` for `zip` (Windows 10 and later ship `tar`).
   - `osGroups(archives)`: the archives grouped by `os` in the manifest's order (macOS, Windows, Linux as WS-07.4 lists them when the manifest does not decide), labels `macOS`, `Windows`, `Linux`; `formatFileSize(bytes)` (`12.3 MB`).
   - Unit tests `test("WS-07.3 ...")`, `test("WS-07.4 ...")` on the `beta-with-manifest.json` data.
2. No page without a release (WS-07.1's last sentence): pick the smallest way that leaves no `download/` folder in `out` when the generated file is `null`, and record it as D4 in this README. Try first an optional catch-all `app/download/[[...section]]/page.tsx` with `generateStaticParams()` returning `[{ section: [] }]` or `[]` and `dynamicParams = false`; if Next refuses an empty list in an export, a small step after `next build` (in `website/package.json`'s `build`) that removes `out/download/` when the file is `null`, with a unit test. Either way `/download/` answers the site's 404 without a release.
3. The page (only with a release; data from `shown-release.generated.json`, never fetched in the browser):
   - Header: `Download DBTableSketch <version>`, a Beta label for `channel: "beta"`, the release date (`releaseDate`), a link to the release notes (`notesUrl`). Metadata title `Download`.
   - Docker first (`data-testid="docker-command"`): the command in a code block, a Copy button (`aria-label="Copy the Docker command"`) that writes exactly `dockerRunCommand` with `navigator.clipboard.writeText` and says Copied, then "Then open http://localhost:8080, where setup starts." A client component for the button only.
   - Binaries below (`data-testid="binaries"`): one section per OS group (`data-os="macos|windows|linux"`), one entry per archive with the file name as a download link (`downloadUrl`), its size and its SHA-256 (selectable, `font-mono`), and under each group the extract and start commands; then one link to `SHA256SUMS` (`sha256SumsUrl`) with the check command for each OS.
   - The site's design tokens and existing components only (look at the changelog page); no new dependency.
4. D2's fixture builds:
   - A script that builds the website alone (no app) with `SITE_RELEASES_FIXTURE` set, once with `website/scripts/fixtures/releases/beta-with-manifest.json` and once with `no-releases.json`, each copied from `out` to `out-with-release` and `out-without-release`, one after the other, before the main build (Known fact 4); git-ignore both folders.
   - `playwright.config.ts`: two more projects, `with-release` and `without-release`, each with its own `baseURL` on `port + 1` and `port + 2` and `testMatch` for the specs that need them (`download-page.spec.ts` for now); the `chromium` project ignores those specs. The web server command runs the fixture builds, then the main build, then serves the three folders (one command, three `serve-pages-site.ts` processes, or `webServer` as an array whose later entries only serve). With `SITE_URL` (the `website live` job) the fixture projects are left out.
   - Measure the `website build` job's time before and after in Handoff.
5. Playwright `download-page.spec.ts`:
   - `WS-07.3 the Docker command comes first with its tag, and Copy puts exactly it on the clipboard` (`with-release`; grant `clipboard-read` and `clipboard-write`, read `navigator.clipboard.readText()`; the Docker block comes before the binaries in the page order; `:beta` from the fixture's manifest; the address shown).
   - `WS-07.4 one entry per archive grouped by OS with size, link and SHA-256, then SHA256SUMS with each OS's check command` (`with-release`; five entries; every link's `href` is the fixture's download URL; the three check commands and the start commands present).
   - `WS-07.1 without a release there is no download page` (`without-release`: `/download/` answers 404).
   - The header test: version, Beta label, date and notes link.

## Steps
1. `git pull` on `feat/download-page`; `bun install` if `bun.lock` changed.
2. Follow the Code section; in `website/`: `bun test ./scripts ./lib`, `bun run typecheck`; at the root `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the WS-07.3 and WS-07.4 Playwright tests pass in CI on the `with-release` build, the main build has no `/download/` page and every check on the head commit passes.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
