# Part 2: the DELETE /api/account endpoint

## Goal

`DELETE /api/account` with `{password, confirmation}`: 204 and the cookie cleared when the password is right and the confirmation equals the user's email; 422 `wrong_password` (counted as a failed sign-in, AC-01.7) or `confirmation_mismatch` otherwise, deleting nothing; 409 `last_admin` for the instance admin. Afterwards every old cookie answers 401, the old email signs in with `invalid_credentials`, and the old diagram ids answer 404 (AC-02.2, AC-02.4, AC-02.5 server half).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-02 and AC-01.7.
3. `crates/dbtablesketch-server/src/features/accounts/{account_service.rs, handlers.rs, routes.rs, dto.rs}` (`change_password`, `check_current_password`, the `PasswordChange` shape), `src/features/auth/handlers.rs` (`sign_out_everywhere`, `cleared_cookie_answer`, `State<SessionCookies>`), `src/error.rs` (`AppError`, `WrongPassword`: code, status, message), `src/features/accounts/repository.rs` (`ADMIN_ROLE`, `delete_account` from part 1).
4. `crates/dbtablesketch-server/tests/account.rs` (`TestServer`, `store_other_member`, `sign_in`, `assert_error`, `assert_wrong_password`) and `tests/account_deletion.rs` (part 1's data setup).

## Known facts

1. `account_service.rs` `change_password` checks the current password with the sign-in limiter (AC-01.7), and `features/auth/handlers.rs` `sign_out_everywhere` answers `cleared_cookie_answer`: the patterns to copy.
2. `delete_account` (part 1) answers `false` when the user is already gone; the service maps that to `Unauthenticated` as `change_password` does.
3. A deleted user's sessions are deleted in the same transaction, so every old cookie answers 401 through the existing `CurrentUser` extractor with no new code; diagrams answer 404 `not_found` because the rows are gone.

## Code

Files: `src/features/accounts/{account_service.rs, handlers.rs, routes.rs, dto.rs}`, `src/error.rs`, `src/features/auth/handlers.rs` (only to share `cleared_cookie_answer`), new `tests/account_deletion_api.rs`, `scripts/ci/server-tests-on-both-databases.ts`, this README.

1. `error.rs`: two variants beside `WrongPassword`, each with code, status and message like the others: `ConfirmationMismatch` (422, `confirmation_mismatch`, "Type your email to confirm.") and `LastAdmin` (409, `last_admin`, "The instance admin cannot delete their account.").
2. `dto.rs`: `DeleteAccountRequest { password: String, confirmation: String }` (`Deserialize`, not `Debug`, so the password never reaches a log).
3. `account_service.rs`: `pub struct AccountDeletion { password, confirmation, client_address }` (not `Debug`) and
   ```
   /// Deletes the signed-in user's account (AC-02.2, AC-02.5, D4): the admin is refused first,
   /// then a confirmation other than the user's email, then the password as `change_password`
   /// checks it (counted, AC-01.7); then the user, their diagrams and sessions in one transaction.
   pub async fn delete_account(&self, user: &User, deletion: AccountDeletion) -> Result<(), AppError>
     if user.role == ADMIN_ROLE -> Err(LastAdmin)
     if !confirmation.trim().eq_ignore_ascii_case(user.email.trim()) -> Err(ConfirmationMismatch)   // D5
     self.check_current_password(user, Some(password), client_address).await?
     if !self.users.delete_account(&user.id).await? -> Err(Unauthenticated)
   ```
4. `handlers.rs`: `delete_account(State<AccountService>, State<SessionCookies>, ClientAddress, CurrentUser, Result<Json<DeleteAccountRequest>, JsonRejection>) -> Result<Response, AppError>`: `InvalidJson` on a bad body, then the service, then 204 with the cookie cleared (make `cleared_cookie_answer` `pub(crate)` in `auth/handlers.rs` and reuse it, or move it next to `SessionCookies`; one copy only). `routes.rs`: `.route("/account", get(read_account).patch(update_account).delete(delete_account))`; update the doc comment.
5. `tests/account_deletion_api.rs` (add to `databaseTestFiles`), a `TestServer` like `tests/account.rs` (setup makes the admin; a member stored as `store_other_member` does, signed in through `/api/auth/sign-in`, twice for two browsers):
   - `// AC: AC-02.2` `deleting_the_account_answers_204_clears_the_cookie_and_deletes_everything`: the member has two diagrams; `DELETE /api/account` with the right password and the email in another case answers 204 with a `Set-Cookie` that clears the session cookie; no user, diagram or session row of the member is left; the admin's rows stay.
   - `// AC: AC-02.2` `a_wrong_password_or_confirmation_deletes_nothing`: wrong password answers 422 `wrong_password`, a confirmation of another email 422 `confirmation_mismatch`, an empty body 400 or `invalid_json` as the other routes; after each the member, their diagrams and sessions are all still there.
   - `// AC: AC-02.2` `wrong_delete_passwords_count_as_failed_sign_ins`: five wrong passwords, then the right one answers 429 `too_many_sign_ins` (AC-01.7's count), and nothing was deleted.
   - `// AC: AC-02.4` `after_the_deletion_old_cookies_old_email_and_old_diagrams_are_gone`: both of the member's tokens answer 401 on `GET /api/account`; signing in with the old email and password answers 401 `invalid_credentials`; the member's diagram ids answer 404 `not_found` to the admin.
   - `// AC: AC-02.5` `the_admin_cannot_delete_their_account`: the admin with the right password and email answers 409 `last_admin`, and the admin, their session and diagrams stay.
   - `// AC: AC-02.2` `deleting_needs_a_session`: no cookie answers 401.

## Steps

1. `git pull` on `feat/delete-account`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the AC-02.2, AC-02.4 and AC-02.5 API tests pass in CI on SQLite and PostgreSQL and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
