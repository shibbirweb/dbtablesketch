# DBTableSketch plans

Planning docs for DBTableSketch, a self-hostable, open source database
diagram tool you can use by drawing on a canvas or writing DBML. Backend in Rust. Two deployment modes: static
mode on GitHub Pages (WASM, browser-only storage) and server mode
(self-hosted). Building starts after planning is complete, UI first.

| Doc | Purpose | Status |
| --- | --- | --- |
| [01-research.md](01-research.md) | Goal, license notes, where we stand out | draft |
| [02-feature-inventory.md](02-feature-inventory.md) | Full feature list with IDs and our additions | draft |
| [03-feature-scope.md](03-feature-scope.md) | Inventory features grouped into build phases, mode table, build order | draft |
| [04-decisions.md](04-decisions.md) | Decisions and recommendations | draft |
| [05-code-mode.md](05-code-mode.md) | Writing the schema as DBML, two-way sync with the canvas | draft |
| [06-data-model.md](06-data-model.md) | Diagram document format: schema, layout, ids, validation, mappings | draft |
| [07-site.md](07-site.md) | Website (landing + docs), following the SendMock project's setup | draft |
| [08-releases.md](08-releases.md) | Branches, versions, changelog, release workflows and channels (from SendMock) | draft |
| [09-core-interface.md](09-core-interface.md) | Messages between the UI and the core (worker), storage adapter, conformance tests | draft |
| [10-architecture.md](10-architecture.md) | Architecture (Axum research), design patterns, folder structure | draft |
| [11-ui-architecture.md](11-ui-architecture.md) | Svelte app: routes, editor layout, canvas, state, commands, shortcuts, theming, accessibility | draft |
| [12-phase-0.md](12-phase-0.md) | Phase 0 plan: repository, workspaces, CI, version script, acceptance check, skeletons, Pages deploy, rulesets | draft |
| [PROGRESS.md](PROGRESS.md) | Where the project stands, next up, resume point | live |
| [acceptance/README.md](acceptance/README.md) | Feature IDs, acceptance criteria rules, Definition of Done | live |

## Next planning steps

Ordered for a UI-first build.

1. Review the diagram data model (`06-data-model.md`) and settle its open
   questions.
2. Review the core interface (`09-core-interface.md`).
3. Write the UI architecture doc: app layout, panels, Svelte Flow node
   types, state, routing for GitHub Pages, project structure.
4. Spike: Svelte Flow with 500, 2,000 and 5,000 tables; measure frame rate
   and memory against the D11 targets.
5. Break the UI work (D14 steps 1 to 3) into tasks.
6. Later, before the Rust core: sqlparser-rs coverage spike on real MySQL and
   PostgreSQL dumps, server architecture doc, yrs real-time spike.
7. Settle remaining decisions: app database (D6), storage model (D7), AI
   provider (D8).
