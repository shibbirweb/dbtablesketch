# Part 2: Email and single sign-on

## Goal

Mail and outside sign-in are specified, with a server that has neither working as before.

## Read first

1. This plan's README and part 1's Handoff.
2. TM-08 in `docs/plans/02-feature-inventory.md` (`grep -n`), D3 (`openidconnect`), D6 in `docs/plans/04-decisions.md`.
3. SV-04, SV-05 and AC in `docs/plans/acceptance/07-platform.md`.
4. The files the Code section names.

## Known facts

- The password reset is the operator's until now (D6); secrets of the instance are set by environment or by the admin's page (SV-05).
- SAML has few Rust libraries and many known attacks on XML signatures; OpenID Connect covers most identity providers.
- Invitations are links already (D24 of `04-decisions.md`): the mail of this part sends the same link and adds no second way in. An address is never confirmed to anybody, by an answer, by its time or by a mail that says too much.
- Suspending an account (SV-10.3) ends its sessions; an outside sign-in has to respect it, and so has a provider that takes a person away.
- `SameSite=Lax` stays (D24): OpenID Connect's redirect back is a top-level navigation, SAML's POST from another site is not and gets no such cookie.
- Begin with the check runs of the branch's newest commit (the handover after `ddda2540`; its push cancels the run of the one before).

## Code

Files: `docs/plans/acceptance/07-platform.md`, `05-sharing-teams.md`, `acceptance/README.md`, `docs/plans/04-decisions.md`.

1. **SMTP** as an admin's setting with a test mail; no secret is ever answered back; a fake SMTP server in the tests.
2. **Mails**: invitation, reset, and which notifications there are, each person's choice, a link to turn them off.
3. **OpenID Connect**: sign-in, linking to an account, who may join, sign-out, provisioning into teams by a claim; a provider in a container in CI.
4. **SAML**: decide by the libraries whether it is in this milestone, and what stands in its place if not.
5. **The audit trail**: which events, how long, who reads it, export.

## Steps

1. `git pull` on `docs/phase-3-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Email and TM-08 have criteria, new feature IDs stand in the inventory first.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No criterion lets an outside identity take over an existing account by its email alone.
- Tick this part in README Status and rewrite README Handoff.
