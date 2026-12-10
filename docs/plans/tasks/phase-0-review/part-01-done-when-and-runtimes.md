# Part 1: Done-when and runtimes

## Goal

Create `findings.md` and add the rows for `12-phase-0.md:1` to `:101`: the Status line, the six done-when bullets, W0 (before it starts), Runtimes and the workstreams table. Workstream details (W1 to W10) are parts 2 and 3.

## Read first

- `README.md` (rules, the findings row format).
- `docs/plans/12-phase-0.md` lines 1 to 101.

## Known facts

- Checked 2026-12-10 on `d8252ae` (adviser): default branch `develop`, merge commits only, ruleset "Core Protection" active, Pages served from the workflow at `http://shibbir.me/dbtablesketch/` (Base, Live settings). `package.json:7` pins `bun@1.4.4`; `rust-toolchain.toml` pins `1.100.1` with rustfmt and clippy; `.nvmrc` is `26.13.1`. `package.json:14` to `:19` hold `format`, `lint`, `check` (`format:check`, `lint`, `typecheck`) and `test`.
- Since 2026-12-10 (#501) Node also runs Lighthouse, through Playwright, in `website/tests/e2e/landing-page-lighthouse.spec.ts` (the Runtimes section names only Playwright).
- Planning decisions changed the website from Svelte to Next.js on 2026-11-30 (D16, AGENTS.md), after this doc was reviewed on 2026-11-29.

## Code

- Create `docs/plans/tasks/phase-0-review/findings.md`:

  ```markdown
  # Phase 0 review findings

  Rows follow the format in `README.md` (Shared result files). Checked against `origin/develop` and GitHub's live settings; the date of each check is in Found.

  | ID | Section | Plan says | Found | Kind | Action | Result |
  |---|---|---|---|---|---|---|
  ```

- The checks, one row each (or one grouped row where the README allows), in this order:
  1. Status line (`:3`): "draft (2026-11-29), reviewed 2026-11-29". Kind drift; Action: the new line `Status: done (W1 to W10 merged; reviewed against the repository 2026-12-10, findings in docs/plans/archive/phase-0-review/findings.md)`.
  2. Done-when 1 (`:20`): `bun scripts/ci/repo-settings.ts` (read mode, no `--apply`) reports no problems; `gh api repos/shibbirweb/dbtablesketch/rulesets/28317018 --jq '.conditions, [.rules[].type]'` shows both branches and the pull request, required checks and code scanning rules; `gh api repos/shibbirweb/dbtablesketch/branches/main --jq .name` exists.
  3. Done-when 2 (`:23`): every workflow in `.github/workflows/` has a gate job (`passed`, `website passed`) and no path filters (`bun test scripts/ci/workflow-gates.test.ts`); the ruleset's required checks list (`gh api .../rulesets/28317018 --jq '.rules[] | select(.type=="required_status_checks") | .parameters.required_status_checks[].context'`) matches the job names in `ci.yml` and `website.yml`.
  4. Done-when 3 (`:26`): the doc names `https://shibbirweb.github.io/dbtablesketch/`; check `curl -sIL -o /dev/null -w '%{http_code} %{url_effective}\n'` for that address, `/docs/` and `/app/`, and record where it ends (expected drift: the custom domain `shibbir.me`, which PROGRESS.md's Live preview row names). Also "landing page placeholder" and "docs skeleton": the site now has more; drift wording.
  5. Done-when 4 (`:30`): `bun scripts/version.ts check` passes and `bun scripts/version.ts next minor` prints `0.1.0-beta.1`.
  6. Done-when 5 (`:33`): `bun scripts/acceptance.ts` passes and `bun scripts/acceptance.ts --all | grep -E "^(DR-01|DR-02|DR-03|DR-06|DR-07|WS-01|CR-01) "` shows each with every criterion tested; `.github/workflows/ci.yml` has the `acceptance` job running it with `--reports`.
  7. Done-when 6 (`:35`): `PROGRESS.md` Stage row (`grep -n "Stage" docs/plans/PROGRESS.md`) still says "Phase 0, repository setup". Kind drift; Action `adviser: Stage row says Phase 1 (first beta), Phase 0 done`.
  8. W0 rows (`:40` to `:47`): tool versions (the pins above; `oven-sh/setup-bun` with `bun-version-file: package.json` in `ci.yml` and `website.yml`, `grep -n "bun-version-file" .github/workflows/*.yml`); formatting and lint tools (`grep -n "prettier-plugin-svelte\|eslint-plugin-svelte\|svelte-check" package.json apps/web/package.json packages/*/package.json`; clippy with warnings as errors: `grep -n "clippy" .github/workflows/ci.yml`); owner steps: Pages source (Base), Actions may create and approve pull requests (`gh api repos/shibbirweb/dbtablesketch/actions/permissions/workflow`), Dependabot security updates (`gh api repos/shibbirweb/dbtablesketch/automated-security-fixes`), the `dbtablesketch.com` domain (optional; record that the site uses `shibbir.me` instead).
  9. Runtimes (`:49` to `:63`): `bunx --bun` in the package scripts (`grep -rn "bunx --bun" package.json */package.json apps/*/package.json packages/*/package.json`); Vitest on Bun; Node only for Playwright, pinned by `.nvmrc` and `actions/setup-node` with `node-version-file: .nvmrc` (`grep -n "node-version-file" .github/workflows/*.yml`); Lighthouse (#501) now also runs on Node through Playwright: drift, Action add "and Lighthouse, through Playwright (WS-10.3)".
  10. Workstreams and order (`:65` to `:101`): each workstream merged; find each pull request with `gh pr list --state merged --search "W<n> in:title" --json number,title` or `git log origin/develop --oneline --grep "#272\|#273\|#274\|#277\|#278\|#250\|#279"` and record the numbers in one grouped row. SPIKE-01 (#305): `gh issue view 305 --json state,title`; whether D11 was settled by it (`grep -n "D11" docs/plans/04-decisions.md | head`); PROGRESS lists D11's zoom point as still open.
- Pattern to copy: none; the row format is in `README.md`.
- Local checks: `bun scripts/ci/no-em-dash.ts`, `bun run format:check` (Prettier formats markdown).

## Steps

1. `git pull` on `docs/phase-0-review`.
2. Create `findings.md` and write each row as soon as its check is done (clean stop point: after any row).
3. Run the local checks.
4. Tick this part in Status and rewrite Handoff (the next free ID, the count of rows by Kind), commit (`docs:[#507] Phase 0 review: done-when, before it starts and runtimes`), push, wait for CI and fix what this part broke.

## Done when

- `findings.md` has a row for the Status line, each of the six done-when bullets, W0's three table rows, Runtimes and the workstreams table, each with evidence in Found and a Kind and Action.
- CI passes on the head commit.

## Review before ending

- Re-run two of the commands and compare with the rows.
- Tick this part in README Status and rewrite README Handoff.
