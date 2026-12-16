# delete-account Delete account (#231, AC-02)

AC-02: a member deletes their own account from `/settings/account`. A dialog says how many diagrams go with it, asks for the password and the email typed out; `DELETE /api/account` deletes the user, their diagrams and their sessions in one transaction and clears the cookie. The instance admin cannot delete their account (there is no other admin yet). It covers AC-02.1 to AC-02.5 in `docs/plans/acceptance/02-diagrams-and-storage.md`.

`docs/plans/02-feature-inventory.md` (2.9 Accounts) sets the shape. It builds on `docs/plans/archive/instance-settings-and-accounts/` (`/settings/account`, the accounts feature, AC-01.7's counted wrong password) and the sessions and diagrams features (SV-04, SV-06).

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue delete-account part N from docs/plans/tasks/delete-account/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/delete-account` (runs beside other independent feature worktrees, owner 2026-12-16) | 2026-12-17 |
| Branch | `feat/delete-account` from `origin/develop` at `f9fe5080`; each part pulls it first | 2026-12-17 |
| Commits | `<type>:[#231] summary` | 2026-12-17 |
| Pull request | #785 (draft; part 3 marks it ready) | 2026-12-17 |
| CI | every part | 2026-12-17 |
| Issues | #231 (AC-02); part sub-issues #782 to #784 (label `part`) | 2026-12-17 |
| Criteria | AC-02.1 to AC-02.5 (tests name them; the adviser ticks them at the fold) | 2026-12-17 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/delete-account`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1, RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. A part that adds or renames a CI job says so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Other feature worktrees run at the same time (update-check, source-code-link): stay inside this plan's files; a merge of `develop` into the branch uses `git fetch && git merge origin/develop -m "chore:[#231] merge develop into feat/delete-account"`.
- Ports and adapters (AGENTS.md, Architecture): the deletion is a `UserRepository` method with both adapters (`infrastructure/db/sqlite.rs`, `postgres.rs`), the rules (password, confirmation, admin) in `account_service.rs`, the handler thin. No new dependency.
- Test passwords built at run time (CodeQL flags literals). Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]` (never inside the body); Vitest and Playwright tests name them in the title. New Rust test files that use the database go in `databaseTestFiles` (`scripts/ci/server-tests-on-both-databases.ts`), so they run on SQLite and PostgreSQL.
- Playwright tests against the server go in `apps/web/tests/server/<area>-<feature>.spec.ts`, each test on its own fresh server (`server-fixture.ts`). Never run Playwright locally; CI's `server e2e` job runs them.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`. App: the changed package's Vitest and `bun run check`.
- No user-visible change until part 3, which adds the `CHANGELOG.md` line. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/delete-account/`.

## Shared result files

- `crates/dbtablesketch-server/src/features/accounts/` (`repository.rs`, `account_service.rs`, `handlers.rs`, `routes.rs`, `dto.rs`) and both database adapters.
- `crates/dbtablesketch-server/tests/account_deletion.rs`.
- `apps/web/src/routes/settings/account/+page.svelte`, `apps/web/src/lib/server-api/account-client.ts` and a delete account dialog component.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-deletion-in-one-transaction.md` | opus | #782 | `UserRepository::delete_account` in both adapters: the user's sessions, diagrams (their favorites and thumbnails with them) and the user deleted in one transaction, all or nothing (AC-02.3, AC-02.4 database half) |
| 2 | `part-02-delete-account-endpoint.md` | opus | #783 | `DELETE /api/account`: password (`wrong_password`, counted as AC-01.7), confirmation (`confirmation_mismatch`), the admin refused (409 `last_admin`), 204 with the cookie cleared; old cookies 401, old email `invalid_credentials`, old diagram ids 404 (AC-02.2, AC-02.4, AC-02.5 server half) |
| 3 | `part-03-dialog-and-ready.md` | opus | #784 | The Delete account section and dialog on `/settings/account` (diagram count, password, typed email, Delete disabled until it matches), the admin's message in its place, Playwright, the CHANGELOG line and the pull request ready (AC-02.1, AC-02.5 page half) |

## Status

- [x] Plan drafted 2026-12-17.
- [x] Part 1 Deletion in one transaction (AC-02.3, AC-02.4), 2026-12-17
- [x] Part 2 Delete account endpoint (AC-02.2, AC-02.4, AC-02.5), 2026-12-17
- [ ] Part 3 Dialog and ready (AC-02.1, AC-02.5)

## Decisions

- D1 (2026-12-17, adviser): the deletion runs explicit statements in one transaction, in this order: the user's sessions, the user's diagrams (their favorites and thumbnails go by `ON DELETE CASCADE`), then the user row (which also removes the user's favorites on other diagrams). Reason: AC-02.3 fails the transaction after the diagrams are deleted, which needs the diagrams deleted by their own statement before the user's; the cascades stay as the safety net.
- D2 (2026-12-17, adviser): AC-02.3's failure comes from a trigger the test adds to its own database that refuses `DELETE` on `users` (SQLite `RAISE(ABORT, ...)`, PostgreSQL a trigger function raising an exception), so the code has no test-only seam.
- D3 (2026-12-17, adviser): the dialog's diagram count comes from the existing `GET /api/diagrams` list (one request when the dialog opens; the list is not paged, DM-01.8), so the account API gains no count field.

- D4 (2026-12-17, adviser): `DELETE /api/account` checks in this order: the admin (409 `last_admin`, nothing counted), the confirmation (422 `confirmation_mismatch`, nothing counted), then the password as `change_password` checks it (`too_many_sign_ins`, `wrong_password` counted, AC-01.7). Reason: only a real password guess should count toward the sign-in limit, and the admin learns at once that the action is not open to them.
- D5 (2026-12-17, adviser): the confirmation matches the user's email after trimming spaces and without regard to case, as emails are compared everywhere else (AC-01.5); the dialog compares the same way.

## Handoff

- Done: part 2. `DELETE /api/account` with `{password, confirmation}` (`DeleteAccountRequest` in `dto.rs`, a missing field counts as empty) in `routes.rs`; the thin handler `delete_account` in `handlers.rs` answers 204 with the cookie cleared; `AccountService::delete_account(user, AccountDeletion)` in `account_service.rs` checks in D4's order: admin 409 `last_admin`, confirmation (trimmed, without case, D5) 422 `confirmation_mismatch`, then `check_current_password` (429 `too_many_sign_ins`, 422 `wrong_password` counted), then `UserRepository::delete_account` (`false` maps to 401 `unauthenticated`). A bad body answers 400 `invalid_json`. `AppError::ConfirmationMismatch` and `AppError::LastAdmin` in `error.rs` with the messages "Type your email to confirm." and "The instance admin cannot delete their account.". `cleared_cookie_answer` moved from `auth/handlers.rs` to `auth/cookie.rs` as a `pub fn` (the auth `handlers` module is private, so `pub(crate)` there could not be reached); sign-out and sign-out everywhere use it from there. Tests in `tests/account_deletion_api.rs` (6, in `databaseTestFiles`): AC-02.2 204 with the cookie cleared and only the admin's rows left, wrong password, empty password, wrong confirmation and no body delete nothing, five wrong passwords then 429, no session 401; AC-02.4 both browsers' cookies 401, old email `invalid_credentials`, old diagram ids 404 `not_found` to the admin; AC-02.5 the admin gets 409 `last_admin`, keeps the cookie, session and diagram. Passing locally on SQLite; CI runs PostgreSQL.
- CI: the first push's CodeQL flagged the empty password literal in `tests/account_deletion_api.rs` as a hard-coded password; the test now builds it at run time (`empty_password()`), so even an empty test password goes through `test_password`.
- CI: on `4707c0c0` every check passed except CodeQL (fixed above), including `server tests (PostgreSQL 15)` with these tests. On `9d8c2cc7` CodeQL, all three `rust` jobs and `server e2e` passed; `server tests (PostgreSQL 15)`, the three `sql` jobs and `docker image` (with the `passed` gates) failed twice, before any step ran, on Docker Hub pulls (`429 Too Many Requests` and registry auth errors), not on this part's code. If they still fail on the head commit, the adviser re-runs them once Docker Hub answers (`gh run rerun <run> --failed`).
- Left: part 3 (the dialog on `/settings/account`, Playwright, CHANGELOG line, pull request ready).
- Notes for part 3: `wrong_password` answers carry the field error under `fields.current_password` (the shared `AppError::WrongPassword` shape), not under `password`; the dialog shows it under its password input. `last_admin` and `confirmation_mismatch` have no `fields`.
- Decisions: D1 to D5, nothing new.
- Files: `src/error.rs`, `src/features/accounts/{account_service.rs, handlers.rs, routes.rs, dto.rs}`, `src/features/auth/{cookie.rs, handlers.rs}`, `tests/account_deletion_api.rs`, `scripts/ci/server-tests-on-both-databases.ts`.
- Open questions: none.
