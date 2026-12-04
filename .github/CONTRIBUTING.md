# Contributing to DBTableSketch

Thanks for helping. This page covers how the project works: branches, commits, the changelog, tests and labels. The full rules for code are in [AGENTS.md](../AGENTS.md), and the plan is in [docs/plans](../docs/plans/README.md).

DBTableSketch is setting up its repository (Phase 0). The best ways to help right now are to read the plan, comment on issues and start a discussion with ideas.

## Setup

You need:

- [Bun](https://bun.sh) (version in `package.json` under `packageManager`) for all JavaScript and TypeScript: packages, scripts, linting and tests. Do not add npm, pnpm or yarn lockfiles.
- [Rust](https://www.rust-lang.org/) through [rustup](https://rustup.rs); the toolchain pinned in `rust-toolchain.toml` installs itself on first use.
- [Node](https://nodejs.org) only for tools that cannot run on Bun (the Playwright end-to-end tests), at the version in `.nvmrc` (`nvm use`).

Then:

```bash
bun install          # JavaScript dependencies
bun run check        # formatting, lint and type checks
bun run test         # script tests
cargo test           # Rust tests
cargo clippy --all-targets -- -D warnings

# end-to-end tests of the app (Node from .nvmrc)
cd apps/web && nvm use
bunx playwright install chromium   # first time only
bun run test:e2e

# end-to-end tests of the whole GitHub Pages site: website and app under /dbtablesketch/
cd website && nvm use && bun run test:e2e
```

The end-to-end tests serve their build on port 4173 (app) and 4174 (site). When more than one worktree runs them, give each its own port with `E2E_PORT` (for example `E2E_PORT=4175 bun run test:e2e`); a port already in use fails the run instead of testing another worktree's build.

Run the app locally with `bun run --filter @dbtablesketch/web dev`. The app has the editor's design preview on a sample diagram at `/d/online-shop` (listed under Design previews on the start page). It is in every build except the stable channel (`PUBLIC_APP_CHANNEL=stable`); `PUBLIC_DESIGN_PREVIEW=false` leaves it out of any other build, and `bun scripts/design-preview-flag.ts` checks both ways. Run the website (Next.js with Fumadocs) with `bun run --filter @dbtablesketch/website dev`, then open http://localhost:5190/. The user docs live in `docs/wiki/`; the website copies them in before every build. To see the built site as GitHub Pages serves it, with the app at `/app/`, run `PAGES_BASE_PATH=/dbtablesketch bun scripts/build-pages-site.ts`, then `bun run --filter @dbtablesketch/website preview` and open http://127.0.0.1:4174/dbtablesketch/.

## Find something to work on

- Every planned feature is an issue with a feature ID in its title, for example `(TB-11)`, grouped by [milestone](https://github.com/shibbirweb/dbtablesketch/milestones).
- Issues labelled `good first issue` are a good start.
- Comment on an issue before starting, so work is not done twice.

## Branches

- Branch from the latest `develop`: `feat/*`, `fix/*`, `docs/*` or `chore/*`.
- Open pull requests into `develop`. `main` only takes merges from `develop` when a stable release is promoted.

## Commits

- `feat:[#ISSUE] summary` for features and `fix:[#ISSUE] summary` for fixes: the issue number in square brackets right after the colon, then a one-line summary. Example: `feat:[#12] add table groups`.
- `docs:`, `test:`, `chore:`, `ci:` and `refactor:` for everything else, with the same issue number; `feat!:` for breaking changes.
- No co-author trailers.

## Changelog

- A change users can see adds a line under `## [Unreleased]` in [CHANGELOG.md](../CHANGELOG.md), in the same pull request, under `### Added`, `### Changed`, `### Fixed` or `### Removed`.
- Write it for users: what the change does and where to find it.
- Docs, tests, chores, CI and refactors add nothing.
- Release notes come only from this file.

## Tests and acceptance criteria

- Every feature has numbered acceptance criteria in [docs/plans/acceptance](../docs/plans/acceptance/README.md).
- Every change comes with tests that run in CI.
- Tests that prove a criterion name its ID: `// AC: TB-11.1` in Rust, `test("TB-11.1 ...")` in Vitest and Playwright.

## Pull requests

- Fill in the template: a summary, the linked issue and a test plan as plain bullet points.
- Keep pull requests focused on one change.
- Pull requests are merged with a merge commit (never squashed), so every commit on your branch stays in the history: give each one a message in the commit format.
- All checks must pass before a pull request is merged.

## Labels

| Label | Used for |
| --- | --- |
| `feature` | A planned feature from the roadmap |
| `bug` | Something does not work (the bug report form) |
| `enhancement` | A new idea or improvement (the feature request form) |
| `documentation` | Docs that are wrong, unclear or missing |
| `task`, `spike` | Work that is not a feature; time-boxed experiments |
| `area: ...` | The part of the product (canvas, code mode, server, website, ...) |
| `good first issue`, `help wanted` | Good starting points; extra hands welcome |

## Writing

- Plain, concrete sentences: say what something does and how to use it.
- Never use the em-dash character in code, comments, commits or docs.

## License

By contributing, you agree that your contributions are licensed under the [AGPL-3.0](../LICENSE).
