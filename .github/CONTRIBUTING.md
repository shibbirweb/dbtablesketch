# Contributing to DBTableSketch

Thanks for helping. This page covers how the project works: branches, commits, the changelog, tests and labels. The full rules for code are in [AGENTS.md](../AGENTS.md), and the plan is in [docs/plans](../docs/plans/README.md).

DBTableSketch is in the planning stage. The best ways to help right now are to read the plan, comment on issues and start a discussion with ideas.

## Setup

Setup instructions arrive with Phase 0. The project will use:

- [Rust](https://www.rust-lang.org/) (version pinned in `rust-toolchain.toml`) for the core and the server
- [Bun](https://bun.sh) for all JavaScript; do not add npm, pnpm or yarn lockfiles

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
