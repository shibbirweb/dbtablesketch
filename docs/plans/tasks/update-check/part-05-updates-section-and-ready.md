# Part 5: the Updates section, and the pull request ready

## Goal

The Updates section on `/settings/instance`: the mode (`off`, `manual`, `daily`), the running version and channel, Check for updates, the offered release (version, date, notes shown as text never HTML, a link, the upgrade command: `docker pull ghcr.io/shibbirweb/dbtablesketch:latest` or `:beta` when the image sets `DBTABLESKETCH_INSTALL_METHOD=docker`, else a link to the release's binaries), "Could not check for updates" with the time, "You are on the latest version" and "Update check works on release builds"; `DBTABLESKETCH_INSTALL_METHOD=docker` in the image; the CHANGELOG line; the pull request description and `gh pr ready` (SV-08.1, SV-08.2 page half, SV-08.6).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-08.
3. `apps/web/src/routes/settings/instance/+page.svelte`, `apps/web/src/lib/server-api/instance-settings-client.ts` (and its `.test.ts`), `apps/web/src/lib/i18n/en.ts` (`settingsPages`), `apps/web/src/lib/features/diagrams/saved-time.ts` (Intl pattern).
4. `apps/web/tests/server/settings-pages.spec.ts` (helpers, the SV-05.1 test that expects no radio), `apps/web/tests/server/diagrams-launchpad.spec.ts` (a `page.route` example).
5. `crates/dbtablesketch-server/src/features/update_check/dto.rs` (`UpdateCheckBody`, `UpdateCheckResultBody`), `Dockerfile` (the `ENV` block), `scripts/ci/docker-image-checks.ts` and its `.test.ts`.

## Known facts

1. Playwright routes the app's own `/api/instance/update-check` answers (D3). The instance-settings plan's D10 kept the mode off the page until now; this part puts it back.
2. The CHANGELOG says only what works: on a self-hosted server the admin can turn on an update check (manual or daily) in Instance settings and sees the newer release with its notes and the upgrade command.
3. The e2e server binary is a `dev` build (D2), so against the real server `GET /api/instance/update-check` answers `result: null` in `off` and `{kind: "development_build"}` in `manual` and `daily`, and `POST` never asks GitHub. Every other result is shown by routing the app's own `/api/instance/update-check` (D3).
4. The answer (D8): `{mode, running_version, channel: "stable"|"beta"|"dev", install_method: "docker"|"binary", result: null | {kind: "development_build"} | {kind: "latest", checked_at} | {kind: "newer_release", checked_at, version, published_at, notes, url} | {kind: "failed", checked_at}}`, times RFC 3339. Both routes answer 403 `forbidden` to a member.
5. No server change is needed in this part except the `Dockerfile`.

## Code

1. New `apps/web/src/lib/server-api/update-check-client.ts`, the same shape as `InstanceSettingsClient` (a `ServerApiRequester`, a replaceable `fetch`):
   - Types `UpdateCheckChannel`, `UpdateInstallMethod`, `UpdateCheckResult` (a union by `kind` in camel case: `{ kind: "developmentBuild" } | { kind: "latest"; checkedAt } | { kind: "newerRelease"; checkedAt; version; publishedAt; notes; url } | { kind: "failed"; checkedAt }`) and `UpdateCheckStatus { mode: UpdateCheckMode; runningVersion; channel; installMethod; result: UpdateCheckResult | null }`.
   - `readStatus()` (`GET`) and `checkNow()` (`POST /api/instance/update-check`), both through one `updateCheckStatusOf(answer)` that reads unknown or missing values safely (an unknown `kind` reads as `null`, an unknown channel as `dev`, an unknown install method as `binary`).
   - `update-check-client.test.ts` (Vitest, fake `fetch` as in `instance-settings-client.test.ts`): `test("SV-08.6 ...")` each kind maps, `newer_release` keeps the notes text as it is; `test("SV-08.8 a member is refused with forbidden")`.
2. New `apps/web/src/lib/features/settings/update-check-text.ts`, pure functions with `update-check-text.test.ts`:
   - `upgradeCommand(channel, installMethod): string | null`: `docker` gives `docker pull ghcr.io/shibbirweb/dbtablesketch:latest`, or `:beta` on the `beta` channel; `binary` gives `null` (the page shows the link to the release's binaries instead). Constant `DOCKER_IMAGE = "ghcr.io/shibbirweb/dbtablesketch"`.
   - `describeCheckTime(isoTime, locale = "en")`: `Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" })`, the raw text when it does not parse (as `describeSavedTime`). `describeReleaseDate(isoTime)` with `dateStyle: "medium"` only.
   - Tests named `SV-08.6 ...` for the commands (stable docker, beta docker, binary null) and `SV-08.7 ...` for the time text.
3. New `apps/web/src/lib/features/settings/updates-section.svelte` (renders props; the page owns the state):
   - Props: `status: UpdateCheckStatus`, `isChecking: boolean`, `checkProblem: string | null`, `onCheck: () => void`.
   - A `<section aria-labelledby>` "Updates", inside the instance settings card below Public sign-up (or as its own card after it, matching the card style of `/settings/account`'s sections).
   - Always: "Version {runningVersion} ({channel})".
   - `result` null and mode `off`: nothing else (SV-08.2). Mode `manual` or `daily` and not a development build: a "Check for updates" outline `Button` (spinner and "Checking..." while `isChecking`), and `checkProblem` under it when the request itself failed.
   - `developmentBuild`: "Update check works on release builds" and no button. `latest`: "You are on the latest version" and "Checked {time}". `failed`: "Could not check for updates" and "Tried {time}" (SV-08.7). `newerRelease`: "Version {version} is available", "Published {date}", the notes in a `<pre class="whitespace-pre-wrap ...">{notes}</pre>` (text interpolation only, never `{@html}`), a link "Release notes on GitHub" to `url` (`target="_blank" rel="noreferrer"`), and the upgrade command in a `<code>` with a label "Upgrade with" when `upgradeCommand` gives one, else a link "Download the new release" to `url`.
   - Every string in `messages.settingsPages` (`en.ts`), named after what it says (`updatesHeading`, `checkForUpdates`, `checkingForUpdates`, `updateCheckModeLabel`, `updateCheckOff`, `updateCheckManual`, `updateCheckDaily` with a hint each, `latestVersion`, `couldNotCheck`, `releaseBuildsOnly`, ...).
4. `apps/web/src/routes/settings/instance/+page.svelte`:
   - The mode radio group joins the form: a `<fieldset>` with `<legend>` "Update check" and three `type="radio"` inputs (Off, Manual, Daily), each with a one-line hint ("Never asks GitHub", "Asks only when you click Check for updates", "Asks once a day"). `updateCheck` joins `changes`, so Save sends it with `instanceSettingWireKeys.updateCheck`, and a field error under `update_check` shows under the group like the sign-up one (the `otherErrors` filter leaves both keys out). Update the header comment (D10 is now done).
   - After `loadSettings` and after every save: `readStatus()` into `updateStatus` (the section shows once both are loaded; a failed status read shows the section with "Could not load the update check" and nothing else, and does not fail the page). A 403 goes through `leaveWhenForbidden`.
   - `checkForUpdates()`: `isChecking`, `checkNow()`, the answer replaces `updateStatus`; an error sets `checkProblem` (`leaveWhenForbidden` first).
5. `apps/web/tests/server/settings-pages.spec.ts` (or a new `apps/web/tests/server/settings-updates.spec.ts` if it grows past about 150 more lines; then it imports the helpers, moved into `account-steps.ts` if both files need them):
   - Change the SV-05.1 test's `toHaveCount(0)` on radios to the three modes with Off checked.
   - `test("SV-08.1 a new instance has the update check off and the admin picks daily")`: Off checked; pick Daily, Save, reload: Daily checked, and `GET /api/instance/settings` has `update_check: "daily"`.
   - `test("SV-08.2 in off mode the Updates section shows only the version and channel")`: the real server; the section has the version line and no button, no result text.
   - `test("SV-08.5 a development build says the check works on release builds")`: the real server in `manual`: the text shows, no button.
   - `test("SV-08.6 ...")` (routed answers, `page.route("**/api/instance/update-check", ...)` for `GET` and `POST`): a stable docker build in `manual`, click Check for updates: version, date, notes holding `<b>bold</b>` show as that text (assert `getByText("<b>bold</b>")` and no `b` element in the section), the link's `href` is the release URL, `docker pull ghcr.io/shibbirweb/dbtablesketch:latest`; a beta docker build shows `:beta`; a binary build shows the "Download the new release" link to the URL and no `docker pull`.
   - `test("SV-08.7 a failed check shows could not check with its time")`: routed `failed` answer: the text and the formatted time.
   - `test("SV-08.8 a member never sees the Updates section")`: the member sent to `/settings/account` sees no "Updates" heading and no "Check for updates".
   - The axe test stays green with the section showing (routed `newer_release` if needed).
6. `Dockerfile`: add `DBTABLESKETCH_INSTALL_METHOD=docker` to the `ENV` block with a `# SV-08.6` comment. `scripts/ci/docker-image-checks.ts`: one more check, ID `SV-08.6`, "the environment sets DBTABLESKETCH_INSTALL_METHOD=docker", same shape as the SV-02.4 loop; update `docker-image-checks.test.ts` (the good config gains the variable, a case without it fails with the SV-08.6 line).
7. `CHANGELOG.md` under `## [Unreleased]`: one line for users (Known fact 2).
8. Pull request #781: `gh pr edit 781 --title "feat:[#270] the update check" --body-file <file in ~/prefetch/dbtablesketch/update-check/>`: what it does (the modes, admin only, the daily check, the offered release and upgrade command, failures), the decisions in short, a plain bullet test plan (no checkboxes), no "Closes #270". Then `gh pr ready 781` once every check on the head commit passes.

## Steps

1. `git pull` on `feat/update-check`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.1, SV-08.2 and SV-08.6 tests pass in CI, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
