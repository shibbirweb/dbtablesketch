# Part 3: the Delete account dialog, and the pull request ready

## Goal

A Delete account section on `/settings/account`: the button opens a dialog that says "This deletes your account and your 3 diagrams. This cannot be undone." (the count from `GET /api/diagrams`, D3), asks for the password and the email typed out, keeps Delete disabled until the typed email matches, and after the deletion leaves for `/login`; the admin sees "The instance admin cannot delete their account." in place of the button; Playwright on the server build; the CHANGELOG line; the pull request description and `gh pr ready` (AC-02.1, AC-02.5 page half).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-02.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `/settings/account` already has the Profile, Password and Session sections (the Session section's Sign out everywhere dialog is the pattern for a confirm dialog), and `useSettingsSession().isAdmin` tells the admin.
2. The CHANGELOG says only what works: on a self-hosted server a member can delete their account and all their diagrams from Account settings.
3. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/delete-account`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the AC-02.1 and AC-02.5 Playwright tests pass in CI, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
