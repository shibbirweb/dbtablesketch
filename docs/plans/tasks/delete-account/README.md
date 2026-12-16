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
- [x] Part 3 Dialog and ready (AC-02.1, AC-02.5), 2026-12-17

## Decisions

- D1 (2026-12-17, adviser): the deletion runs explicit statements in one transaction, in this order: the user's sessions, the user's diagrams (their favorites and thumbnails go by `ON DELETE CASCADE`), then the user row (which also removes the user's favorites on other diagrams). Reason: AC-02.3 fails the transaction after the diagrams are deleted, which needs the diagrams deleted by their own statement before the user's; the cascades stay as the safety net.
- D2 (2026-12-17, adviser): AC-02.3's failure comes from a trigger the test adds to its own database that refuses `DELETE` on `users` (SQLite `RAISE(ABORT, ...)`, PostgreSQL a trigger function raising an exception), so the code has no test-only seam.
- D3 (2026-12-17, adviser): the dialog's diagram count comes from the existing `GET /api/diagrams` list (one request when the dialog opens; the list is not paged, DM-01.8), so the account API gains no count field.

- D4 (2026-12-17, adviser): `DELETE /api/account` checks in this order: the admin (409 `last_admin`, nothing counted), the confirmation (422 `confirmation_mismatch`, nothing counted), then the password as `change_password` checks it (`too_many_sign_ins`, `wrong_password` counted, AC-01.7). Reason: only a real password guess should count toward the sign-in limit, and the admin learns at once that the action is not open to them.
- D5 (2026-12-17, adviser): the confirmation matches the user's email after trimming spaces and without regard to case, as emails are compared everywhere else (AC-01.5); the dialog compares the same way.

## Handoff

- Done: part 3. `AccountClient.deleteAccount({ password, confirmation })` (`DELETE /api/account`; `ApiMethod` in `server-api-request.ts` gained `DELETE`) and `AccountClient.countDiagrams()` (the length of `GET /api/diagrams`, D3; a body that is not a list is `unexpected_answer`), with four Vitest cases in `account-client.test.ts`. `apps/web/src/lib/features/accounts/delete-account-dialog.svelte` (props `isOpen`, `email`, `onOpenChange`, `onDeleted`): counts the diagrams on each open ("Counting your diagrams..." meanwhile, Delete disabled), the warning from `settingsPages.deleteAccountWarning(count)` (no diagrams, one, many; a failed count says "every diagram you saved"), password and "Type your email to confirm" inputs, Delete enabled only with a password and the email matching after trimming and ASCII case (D5); `wrong_password` under the password input (focused), `too_many_sign_ins` with its wait and anything else as a `FormProblem`; Cancel clears the inputs. `/settings/account` has a Delete account section after Session: a member gets the description and button, the admin the sentence "The instance admin cannot delete their account." (AC-02.5); after the deletion `goto("/login", { replaceState: true })`. Labels in `en.ts` `settingsPages`. `tests/server/account-deletion.spec.ts`: five Playwright tests (AC-02.1 count and disabled Delete, deletion to /login with the old email and old cookie refused, wrong password under the field with nothing deleted, axe with the dialog open; AC-02.5 the admin's sentence). CHANGELOG line under Unreleased, Added.
- Local checks: `bun run format:check` and `bun run lint` pass; the account client's Vitest passes (11). `typecheck` and 18 Vitest files fail locally only because the WASM core cannot be built here (`wasm-bindgen` not installed); CI builds it.
- Merge: `develop` merged in at `8faab527` (the pull request conflicted, so no `pull_request` workflow ran on `758c8755`); `en.ts` `settingsPages` conflicted with the update check labels, both kept.
- CI: on `8faab527` all 38 check runs passed, CodeQL, `server tests (PostgreSQL 15)` and `server e2e` among them; `server e2e` ran the five `account-deletion.spec.ts` tests (76 passed). Pull request #785 has its description (what it does, D1 to D5, plain bullet test plan, no "Closes #231") and is ready for review.
- Left: nothing in this plan. The adviser checks the head commit (this README commit), merges, ticks AC-02.1 to AC-02.5 and folds the plan.
- Decisions: D1 to D5, nothing new.
- Files: `apps/web/src/lib/server-api/{account-client.ts, account-client.test.ts, server-api-request.ts}`, `apps/web/src/lib/features/accounts/delete-account-dialog.svelte`, `apps/web/src/routes/settings/account/+page.svelte`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/server/account-deletion.spec.ts`, `CHANGELOG.md`.
- Open questions: none.
