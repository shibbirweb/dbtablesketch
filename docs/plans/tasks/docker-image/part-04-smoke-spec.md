# Part 4: the smoke spec against the image

## Goal

A Playwright smoke spec run by `docker.yml` against the image started with `docker run -p 8080:8080 -v <volume>:/data` and no other setting: it sets up the admin, signs in, creates a diagram, adds a table, imports a SQL file, reloads and finds both (SV-02.6). As the last part (D13) it also writes the pull request description (what the task adds, the test plan as plain bullets) and runs `gh pr ready 765`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-02.6; `apps/web/playwright.server.config.ts` and `apps/web/tests/server/{server-fixture.ts, account-steps.ts, diagram-steps.ts}` (the server specs, which start their own binary).
3. `.github/workflows/docker.yml`, the `image` job (`docker image`: build, size, configuration and `--run` checks); `ci.yml`'s `server-e2e` job (lines about 405 to 465: setup-node from `.nvmrc`, `bunx playwright install --with-deps chromium`, the JUnit upload) as the pattern for the Playwright steps.
4. `scripts/ci/docker-workflow.test.ts`, `scripts/ci/workflow-gates.test.ts` (it counts the Chromium jobs), `scripts/ci/changes.ts` (the `docker` area, D9).
5. `scripts/acceptance.ts`, `TestSuite` and the suite-from-path and suite-from-report functions (about lines 105 to 230): how the `website` suite, which runs in its own workflow, counts as not run in `ci.yml`'s acceptance job.
6. The steps to copy: `apps/web/tests/server/setup-page.spec.ts` and `login-page.spec.ts` (setting up the admin and signing in through the pages), `diagrams-launchpad.spec.ts` (New diagram, Empty, Create), `diagrams-launchpad.spec.ts`'s DM-07.3 test (the Import dialog: paste SQL, apply), and an e2e test that adds a table from the toolbar (`grep -rn "Add table\|addTable" apps/web/tests/e2e/*.ts`).

## Known facts

1. Creating a diagram on the server build goes through the start page's New diagram, which saves through `ServerStorage` with `POST` (server-storage); check it before relying on it, and record what the spec uses.
2. `develop` is merged in (6c5233c5, with the `server-saving` task, PR #773): on the server build New diagram opens the launchpad (DM-07): Name, Database, Start with Empty, Create; Create sends `POST /api/diagrams` and opens `/d/<id>`. Diagrams save to the server (autosave on, 20 seconds; Ctrl/Cmd+S saves at once). This answers Known fact 1.
3. `docker run` with only `-p 8080:8080 -v <volume>:/data` starts with no setup token, so `/setup` asks only for the admin's name, email and password (SV-01.8, SV-04).
4. The smoke spec needs no app build and no binary on the runner: the image serves the app. It needs `bun install` (for `@playwright/test`), Node from `.nvmrc` and Chromium.
5. The `docker image` job is skipped on a call from a publish workflow (D11 b), so the smoke spec runs on pull requests and `develop` only, which is what SV-02.6 asks.

## Code

1. New `apps/web/playwright.docker.config.ts` (copy `playwright.server.config.ts`'s header style): `testDir: "tests/docker"`, `workers: 1`, `fullyParallel: false`, `retries: process.env.CI ? 1 : 0`, `use.baseURL: process.env.DBTABLESKETCH_IMAGE_URL ?? "http://127.0.0.1:8080"`, storage state with the first-visit question answered as `server-fixture.ts` does, reporter list plus JUnit `test-results/docker-smoke-junit.xml` on CI. `apps/web/package.json`: `"test:docker-smoke": "bun ../../scripts/run-exclusive.ts bunx playwright test -c playwright.docker.config.ts"`. The app's main and server configs must not pick up `tests/docker` (check their `testDir`).
2. New `apps/web/tests/docker/docker-smoke.spec.ts`, one test, `SV-02.6 the image run with only a port and a volume sets up, signs in, creates a diagram, adds a table, imports SQL and keeps both after a reload`:
   ```
   goto "/" → redirected to /setup; fill the admin (password built at run time, as account-steps.ts does); submit
   sign in if the setup does not leave the admin signed in (follow what setup-page.spec.ts expects)
   New diagram → Name "Docker smoke", Empty, Create → URL /d/<id>
   add a table from the toolbar (rename it "customers" if the step allows; else read the default name)
   File > Import → paste `CREATE TABLE orders (id INT PRIMARY KEY, customer_id INT);` → Import
   Ctrl/Cmd+S → wait for the save status `/^saved /`
   page.reload() → both tables visible on the canvas (by their names)
   ```
   Steps come from the server specs (Read first 6); import them where they are exported, copy them where they are local to a spec. The spec never starts or stops the container.
3. `docker.yml`, `image` job, after the `--run` check, each step gated on `needs.changes.outputs.docker == 'true'` like its neighbours:
   - "Start the image for the smoke spec": `docker run -d --name dbtablesketch-smoke -p 8080:8080 -v dbtablesketch-smoke:/data dbtablesketch:check` (exactly these options, no `-e`), then wait for `docker inspect --format '{{.State.Health.Status}}'` to read `healthy` within 30 seconds (a short shell loop; fail with `docker logs` printed otherwise).
   - `bun install --frozen-lockfile`, `actions/setup-node` with `node-version-file: .nvmrc` (pinned by SHA as in `ci.yml`), "Install Chromium for Playwright" (`bunx playwright install --with-deps chromium`, `working-directory: apps/web`).
   - "Playwright smoke spec against the image": `bun run test:docker-smoke` in `apps/web`.
   - On failure: upload `apps/web/test-results/` as `playwright-results-docker-smoke` (retention 1 day) and print `docker logs dbtablesketch-smoke`; always: `docker rm -f dbtablesketch-smoke`.
4. `scripts/ci/docker-workflow.test.ts`: `SV-02.6 the docker image job runs the smoke spec against the image started with only a port and a volume` (finds the `docker run` line in the `image` job: `-p 8080:8080`, one `-v <name>:/data`, no `-e` or `--env`; the smoke step after it; both gated like the others). Update `workflow-gates.test.ts` if it counts Chromium or Playwright jobs.
5. `scripts/ci/changes.ts`: the `docker` area gains `apps/web/tests/docker/` and `apps/web/playwright.docker.config.ts` (it already has `apps/web/`; add only if the area lists narrower paths) and its test.
6. `scripts/acceptance.ts`: a `docker` `TestSuite` for `.spec.ts` files under `apps/web/tests/docker/` and the report `docker-smoke-junit.xml`, counted as not run when that report is absent, exactly as `website` is; its tests in `acceptance.test.ts` (copy the website cases). Do not add the report to `ci.yml`'s acceptance job (it comes from another workflow).
7. The pull request #765 description (`gh pr edit 765 --body-file`, a file in `~/prefetch/dbtablesketch/docker-image/`): what the task adds by criterion (SV-02.1 to SV-02.9), D1 to D13 in one line each, the test plan as plain bullets (no checkboxes), no "Closes #264". Then `gh pr ready 765` once every check on the head commit passes.

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.6 tests pass in CI, every check on the head commit passes and pull request #765 is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
