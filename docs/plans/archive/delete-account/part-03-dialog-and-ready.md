# Part 3: the Delete account dialog, and the pull request ready

## Goal

A Delete account section on `/settings/account`: the button opens a dialog that says "This deletes your account and your 3 diagrams. This cannot be undone." (the count from `GET /api/diagrams`, D3), asks for the password and the email typed out, keeps Delete disabled until the typed email matches, and after the deletion leaves for `/login`; the admin sees "The instance admin cannot delete their account." in place of the button; Playwright on the server build; the CHANGELOG line; the pull request description and `gh pr ready` (AC-02.1, AC-02.5 page half).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-02.
3. `apps/web/src/routes/settings/account/+page.svelte` (the Session section and its Sign out everywhere `Dialog`, `endSessions`, the form error handling), `apps/web/src/lib/server-api/account-client.ts` and its test, `apps/web/src/lib/storage/server-storage.ts` (`list()` over `GET /api/diagrams`), `apps/web/src/lib/features/settings/settings-session.svelte.ts` (`isAdmin`, `user`), `apps/web/src/lib/i18n/en.ts` (`settingsPages`).
4. `apps/web/tests/server/account-page.spec.ts` and `account-steps.ts` (how a test sets up the admin, signs a member up and opens the page), `apps/web/tests/server/diagram-steps.ts` (creating diagrams through the API).

## Known facts

1. `/settings/account` already has the Profile, Password and Session sections (the Session section's Sign out everywhere dialog is the pattern for a confirm dialog), and `useSettingsSession().isAdmin` tells the admin.
2. The CHANGELOG says only what works: on a self-hosted server a member can delete their account and all their diagrams from Account settings.
3. From part 2: `DELETE /api/account` takes `{password, confirmation}`; a wrong password answers 422 `wrong_password` with the field error under `fields.current_password` (the shared shape), so the dialog shows it under its password input; `confirmation_mismatch` and `last_admin` have no fields; `too_many_sign_ins` is 429; 204 clears the cookie.

## Code

Files: `apps/web/src/lib/server-api/account-client.ts` and its test, new `apps/web/src/lib/features/accounts/delete-account-dialog.svelte`, `apps/web/src/routes/settings/account/+page.svelte`, `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/account-deletion.spec.ts`, `CHANGELOG.md`, this README.

1. `account-client.ts`: `deleteAccount({ password, confirmation }): Promise<void>` (`DELETE /api/account`, errors as `AuthRequestError` like the others) and `countDiagrams(): Promise<number>` (`GET /api/diagrams`, the list's length; D3). Vitest cases for both (a 204, a 422 `wrong_password` with its field, a 409 `last_admin`, a list of three).
2. `delete-account-dialog.svelte` (props: `isOpen`, `email`, `onOpenChange`, `onDeleted`; it owns its form state): on open it asks `countDiagrams()` and says `messages.settingsPages.deleteAccountWarning(count)`, "This deletes your account and your 3 diagrams. This cannot be undone." (1 diagram, no diagrams: say it naturally, as `en.ts` does for other counts); a password input and an input "Type your email to confirm" (labelled, the email shown in the label or hint); Delete (destructive variant) disabled until the typed email matches after trimming and without case (D5) and a password is typed, busy while sending; the server's errors: `wrong_password` under the password input, `too_many_sign_ins` and others as a `FormProblem`; Cancel closes it and clears the inputs. While the count loads, say "Counting your diagrams..." and keep Delete disabled.
3. `+page.svelte`: a "Delete account" section after Session (card like the others, `aria-labelledby`): for a member a description and a destructive outline "Delete account" button opening the dialog; for the admin (`session.isAdmin`) the text "The instance admin cannot delete their account." in place of the button (AC-02.5). After the deletion: `goto(resolve("/login"), { replaceState: true })` as `endSessions` does. Update the header comment.
4. `tests/server/account-deletion.spec.ts`:
   - `AC-02.1 the dialog counts the diagrams and keeps Delete disabled until the email matches`: a member with three diagrams (through the API); the dialog's text has "your 3 diagrams"; Delete disabled empty, with another email, and with the right email but no password; enabled with the email in another case.
   - `AC-02.1 deleting the account ends on /login and the account is gone`: the right password and email; `/login`; signing in with the old email answers `invalid_credentials` (through `page.request`), and the old session cookie answers 401 on `GET /api/account`.
   - `AC-02.1 a wrong password shows under the field and deletes nothing`.
   - `AC-02.5 the admin sees why they cannot delete their account`: no Delete account button, the sentence shown.
   - axe on the page with the dialog open (as `account-page.spec.ts` does for the page).
5. `CHANGELOG.md` under `## [Unreleased]`: Known fact 2.
6. Pull request #785: `gh pr edit 785 --body-file <file in ~/prefetch/dbtablesketch/delete-account/>` (what it does, D1 to D5 in short, a plain bullet test plan, no "Closes #231"), then `gh pr ready 785` once every check on the head commit passes. If only Docker Hub pull failures remain (the registry outage of 2026-12-17), re-run them once (`gh run rerun <run> --failed`); if they persist, say so in Handoff and leave the pull request in draft.

## Steps

1. `git pull` on `feat/delete-account`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the AC-02.1 and AC-02.5 Playwright tests pass in CI, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
