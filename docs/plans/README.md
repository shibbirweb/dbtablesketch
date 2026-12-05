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
| [11-ui-architecture.md](11-ui-architecture.md) | Svelte app: routes, editor layout, canvas, state, commands, shortcuts, theming, accessibility | reviewed |
| [12-phase-0.md](12-phase-0.md) | Phase 0 plan: repository, workspaces, CI, version script, acceptance check, skeletons, Pages deploy, rulesets | reviewed |
| [PROGRESS.md](PROGRESS.md) | Where the project stands, next up, resume point, parallel work | live |
| [HISTORY.md](HISTORY.md) | Finished work and older log lines moved out of PROGRESS.md | live |
| [acceptance/README.md](acceptance/README.md) | Feature IDs, acceptance criteria rules, Definition of Done | live |
| [tasks/README.md](tasks/README.md) | Task plans: each feature split into parts (split-plan-skill), one session per part, one branch and pull request per task | live |
| [archive/README.md](archive/README.md) | Finished task plans, kept as they were at merge | live |

## Next planning steps

Ordered for a UI-first build. Done so far: data model and core interface
questions settled, UI architecture written and reviewed, Phase 0 plan and
the Phase 0 and Phase 1 acceptance criteria reviewed, the UI work broken
into roadmap issues, storage model decided (D7). Live status is in
[PROGRESS.md](PROGRESS.md).

1. Settle the memory panel details (D12) before PF-02 in Phase 1.
2. Done 2026-11-30: SPIKE-01 measured Svelte Flow with 500, 2,000 and
   5,000 tables; D5 kept, D11 targets and cut-offs confirmed, one D11 point
   open (drawing below about 12% zoom).
3. Before the Rust core (Phase 1b): sqlparser-rs coverage spike on real
   MySQL and PostgreSQL dumps (SPIKE-02), WASM size spike (SPIKE-03), server
   architecture details, Rust crates (D3) and the app database (D6).
4. Later: yrs real-time spike (Phase 3), AI provider (D8, Phase 4).
