# DBTableSketch

**Open source, self-hostable database diagram tool. Design your schema by drawing on a canvas or by writing DBML, and keep both in sync.**

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Status: planning](https://img.shields.io/badge/status-planning-orange.svg)](docs/plans/PROGRESS.md)
[![Roadmap](https://img.shields.io/badge/roadmap-GitHub%20project-6f42c1.svg)](https://github.com/users/shibbirweb/projects/8)

> DBTableSketch is in the planning stage. The plan is complete enough to read and discuss; code starts with Phase 0. Follow progress in [PROGRESS.md](docs/plans/PROGRESS.md) and the [roadmap issues](https://github.com/shibbirweb/dbtablesketch/issues).

## What it will do

- **Canvas editor:** tables, columns, data types per database, indexes, relationships (with on delete / on update), groups, sticky notes, undo and redo, auto layout, minimap, keyboard shortcuts.
- **Code mode:** write the schema as DBML in a code editor with the diagram updating live beside it; canvas edits update the code without losing your comments.
- **Import:** SQL DDL (MySQL, MariaDB, PostgreSQL, SQL Server, SQLite), DBML, Rails `schema.rb`, JSON, files from GitHub.
- **Export:** SQL DDL, Laravel migrations, Laravel Blueprint, AdonisJS migrations, DBML, JSON, Markdown for AI, PNG, JPG, WebP and SVG.
- **Version history:** named versions, preview, restore and visual comparison.
- **Teams (server mode):** accounts, teams, roles, guests, sharing, embeds, real-time collaboration, discussions.
- **For developers:** REST API, MCP server for coding agents, AI assistant with your own provider and key.
- **Fast:** a Rust core compiled to WebAssembly, built for large diagrams, with an optional memory panel.
- **Free:** every feature for every user. No plans, no limits.

## Two ways to run it

| | Static mode | Server mode |
| --- | --- | --- |
| Where | In your browser, hosted on GitHub Pages | Your own server: one binary or one Docker image |
| Accounts | None | Yes, with teams and roles |
| Your data | Your browser storage or files you save | Your server (SQLite by default, PostgreSQL optional) |
| Best for | Personal use, quick designs, demos | Teams and shared diagrams |

## Built with

- **Core:** Rust, compiled to WebAssembly and run in a Web Worker
- **Server:** Rust, Axum, Tokio, SQLx
- **App:** Svelte 5, Svelte Flow, shadcn-svelte, Tailwind CSS, CodeMirror
- **Website:** SvelteKit (static), with docs and versioned builds
- **Tooling:** Bun for all JavaScript and TypeScript (packages, scripts, tests)

## Plan and docs

The full plan lives in [docs/plans](docs/plans/README.md):

- [Feature inventory](docs/plans/02-feature-inventory.md) with an ID for every feature
- [Scope and phases](docs/plans/03-feature-scope.md)
- [Decisions](docs/plans/04-decisions.md)
- [Code mode](docs/plans/05-code-mode.md), [data model](docs/plans/06-data-model.md), [core interface](docs/plans/09-core-interface.md)
- [Architecture and folder structure](docs/plans/10-architecture.md)
- [Website](docs/plans/07-site.md) and [releases](docs/plans/08-releases.md)

## Roadmap

| Release | Contents |
| --- | --- |
| 0.1.0 | Static mode editor in the browser, saved locally, on GitHub Pages |
| 0.2.0 | Server mode: self-hosted server, accounts, server storage |
| 0.3.0 | Sharing, version history, more databases and formats, docs pages, code mode |
| 0.4.0 | Teams, permissions, real-time collaboration, discussions, SSO |
| 0.5.0 | REST API, MCP server, change proposals, AI assistant |
| 1.0.0 | First stable release |

Every planned feature is an issue, grouped by [milestone](https://github.com/shibbirweb/dbtablesketch/milestones) and tracked on the [roadmap board](https://github.com/users/shibbirweb/projects/8).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](.github/CONTRIBUTING.md) and the [code of conduct](.github/CODE_OF_CONDUCT.md). Questions and ideas go to [Discussions](https://github.com/shibbirweb/dbtablesketch/discussions); security reports follow [SECURITY.md](.github/SECURITY.md).

## License

[GNU Affero General Public License v3.0](LICENSE). You can use, change and share DBTableSketch freely; if you run a modified version as a service for others, you must offer them its source code.
