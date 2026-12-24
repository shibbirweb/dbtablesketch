// Roadmap settings: the repository, the project board, labels, milestones, areas and the
// non-feature issues (spikes, planning, upkeep). Feature issues come from the plan docs
// (plan.ts); everything here is the fixed part.

export const repository = "shibbirweb/dbtablesketch";
export const projectOwner = "shibbirweb";
export const projectTitle = "DBTableSketch roadmap";
export const docsBaseUrl = `https://github.com/${repository}/blob/develop/docs/plans`;

export type Label = { name: string; color: string; description: string };

export const typeLabels: Label[] = [
  { name: "feature", color: "1d76db", description: "A planned feature from the roadmap" },
  { name: "bug", color: "d73a4a", description: "Something does not work as it should" },
  { name: "enhancement", color: "a2eeef", description: "An improvement or a new idea" },
  { name: "documentation", color: "0075ca", description: "Docs and planning docs" },
  { name: "task", color: "c5def5", description: "Work that is not a user-facing feature" },
  { name: "spike", color: "fbca04", description: "A time-boxed experiment to answer a question" },
  { name: "dependencies", color: "0366d6", description: "Dependency updates" },
  { name: "security", color: "b60205", description: "Security related" },
  { name: "breaking change", color: "e11d21", description: "Changes behavior users rely on" },
  { name: "needs triage", color: "ededed", description: "Not reviewed yet" },
  { name: "good first issue", color: "7057ff", description: "Good for newcomers" },
  { name: "help wanted", color: "008672", description: "Extra attention is welcome" },
];

export type Area = { name: string; label: string; color: string; prefixes: string[] };

export const areas: Area[] = [
  {
    name: "Canvas editor",
    label: "area: canvas",
    color: "5319e7",
    prefixes: ["CV", "TB", "CO", "DB", "IX", "RL", "GR", "SN", "SE", "NV"],
  },
  { name: "Code mode", label: "area: code mode", color: "0e8a16", prefixes: ["CM"] },
  {
    name: "Diagrams and storage",
    label: "area: diagrams",
    color: "bfd4f2",
    prefixes: ["DM", "PG", "VH", "AC"],
  },
  {
    name: "Import and export",
    label: "area: import-export",
    color: "c2e0c6",
    prefixes: ["IM", "EX", "DC", "TL"],
  },
  {
    name: "Sharing and teams",
    label: "area: collaboration",
    color: "f9d0c4",
    prefixes: ["SH", "TM", "RT", "DS", "PR"],
  },
  {
    name: "AI and API",
    label: "area: ai-api",
    color: "d4c5f9",
    prefixes: ["AI", "AL", "AP", "MC"],
  },
  { name: "Core", label: "area: core", color: "006b75", prefixes: ["CR"] },
  { name: "Performance", label: "area: performance", color: "fef2c0", prefixes: ["PF"] },
  { name: "Theme and access", label: "area: theme", color: "e99695", prefixes: ["TH"] },
  { name: "Server mode", label: "area: server", color: "0052cc", prefixes: ["SV"] },
  { name: "Templates", label: "area: templates", color: "c5def5", prefixes: ["TP"] },
  { name: "Distribution", label: "area: distribution", color: "bfdadc", prefixes: ["DR"] },
  { name: "Website", label: "area: website", color: "d93f0b", prefixes: ["WS"] },
];

export type Milestone = { title: string; description: string };

export const milestones: Milestone[] = [
  {
    title: "0.1.0: Static mode editor",
    description:
      "Phase 0 (repository setup) and Phase 1: the canvas editor in the browser, saved locally, on GitHub Pages.",
  },
  {
    title: "0.2.0: Server mode",
    description:
      "Phase 1b: the self-hosted Rust server, accounts, server storage, Rust core in WASM.",
  },
  {
    title: "0.3.0: Sharing, history, formats and code mode",
    description:
      "Phase 2: sharing and embeds, version history, more dialects and formats, docs site, DBML code mode.",
  },
  {
    title: "0.4.0: Teams and real-time",
    description: "Phase 3: teams, permissions, real-time collaboration, discussions, SSO.",
  },
  {
    title: "0.5.0: API, agents and AI",
    description: "Phase 4: REST API, MCP server, proposals, AI assistant with your own provider.",
  },
  {
    title: "1.0.0: Stable release",
    description: "Stabilization, docs and install channels; first stable promoted to main.",
  },
  { title: "Later", description: "Phase 5 and ideas beyond the first stable release." },
];

/** Plan phase heading in 03-feature-scope.md -> release milestone. */
export const phaseMilestones: Record<string, string> = {
  "Phase 0": "0.1.0: Static mode editor",
  "Phase 1": "0.1.0: Static mode editor",
  "Phase 1b": "0.2.0: Server mode",
  "Phase 2": "0.3.0: Sharing, history, formats and code mode",
  "Phase 3": "0.4.0: Teams and real-time",
  "Phase 4": "0.5.0: API, agents and AI",
  "Phase 4b": "1.0.0: Stable release",
  "Phase 5": "Later",
};

export const phaseNames = Object.keys(phaseMilestones);

/**
 * Acceptance status (the Status column in docs/plans/acceptance/README.md) -> board Status.
 * A status that starts with a key here maps to its value ("Accepted 2026-12-01" is
 * Accepted); null leaves the board Status as it is. A feature without a row is Not started.
 */
export const boardStatusForAcceptance: Record<string, string | null> = {
  "Not started": "Todo",
  "In progress": "In Progress",
  Accepted: "Done",
  Dropped: null,
};

/** Board Status for an item that has none yet and no acceptance status (the task issues). */
export const newItemStatus = "Todo";

export type TaskIssue = {
  key: string;
  title: string;
  phase: string;
  labels: string[];
  body: string;
};

/** Issues that are not features: spikes, planning work and upkeep. */
export const taskIssues: TaskIssue[] = [
  {
    key: "PLAN-01",
    title: "Planning: UI architecture doc",
    phase: "Phase 1",
    labels: ["documentation", "task", "area: canvas"],
    body: "Write the UI architecture doc: app layout, panels, Svelte Flow node types, state, routing for GitHub Pages, folder structure. See `04-decisions.md` (D5, D11, D13, D14) and `09-core-interface.md`.",
  },
  {
    key: "PLAN-02",
    title: "Planning: settle the data model open questions",
    phase: "Phase 1",
    labels: ["documentation", "task", "area: core"],
    body: "Decide the id format (UUIDv7 or shorter), the file extension and whether the viewport is saved in the file. See the open questions in `06-data-model.md`.",
  },
  {
    key: "PLAN-03",
    title: "Planning: settle the core interface open questions",
    phase: "Phase 1",
    labels: ["documentation", "task", "area: core"],
    body: "Decide `tsify` or `ts-rs`, how the light index is sent for very large diagrams, and the clipboard format. See `09-core-interface.md`.",
  },
  {
    key: "PLAN-04",
    title: "Planning: acceptance criteria for Phase 0 and Phase 1",
    phase: "Phase 0",
    labels: ["documentation", "task"],
    body: "Write numbered, testable criteria for every Phase 0 and Phase 1 feature in `docs/plans/acceptance/`, following its README.",
  },
  {
    key: "PLAN-05",
    title: "Planning: acceptance criteria for Phase 1b",
    phase: "Phase 1b",
    labels: ["documentation", "task"],
    body: "Write numbered, testable criteria for every Phase 1b feature (CR-03, CR-04, SV-01 to SV-09, AC-01, AC-02, DM-01, DM-03, DM-05, DM-07, DM-08, DM-10, DM-11, DR-05, WS-07) in `docs/plans/acceptance/`, following its README, and decide D3's other rows and D6 in `04-decisions.md`.",
  },
  {
    key: "PLAN-06",
    title: "Planning: acceptance criteria for Phase 2",
    phase: "Phase 2",
    labels: ["documentation", "task"],
    body: "Write numbered, testable criteria for every Phase 2 feature (dialects and constraints, import, export, the docs site, sharing, the playground, version history, code mode and the panels) in `docs/plans/acceptance/`, following its README, and decide what Phase 2 needs in `04-decisions.md`.",
  },
  {
    key: "SPIKE-01",
    title: "Spike: Svelte Flow with 500, 2,000 and 5,000 tables",
    phase: "Phase 1",
    labels: ["spike", "area: performance"],
    body: "Measure frame rate and memory for Svelte Flow against React Flow at 500, 2,000 and 5,000 tables, against the D11 targets in `04-decisions.md`.",
  },
  {
    key: "SPIKE-02",
    title: "Spike: sqlparser-rs coverage on real MySQL and PostgreSQL dumps",
    phase: "Phase 1b",
    labels: ["spike", "area: core"],
    body: "Check sqlparser-rs on real `mysqldump` and `pg_dump` output: CREATE TABLE, ALTER TABLE, indexes, foreign keys, comments, enums. See D3 and D6 in `04-decisions.md`.",
  },
  {
    key: "SPIKE-03",
    title: "Spike: WASM bundle size and the core / import split",
    phase: "Phase 1b",
    labels: ["spike", "area: core", "area: performance"],
    body: "Build the core crate to WASM with size settings, measure `core.wasm` and `import.wasm`, and confirm the split boundary and the 2 MB target (D11).",
  },
  {
    key: "SPIKE-04",
    title: "Spike: dbml-rs for lossless DBML editing",
    phase: "Phase 2",
    labels: ["spike", "area: code mode"],
    body: "Evaluate the `dbml-rs` crate: DBML spec coverage (optional `?` refs, Records, checks) and whether it keeps comments and formatting for canvas-to-code sync. See `05-code-mode.md`.",
  },
  {
    key: "SPIKE-05",
    title: "Spike: yrs real-time sync with the Svelte UI",
    phase: "Phase 3",
    labels: ["spike", "area: collaboration"],
    body: "Not needed any more: D26 in `04-decisions.md` (2026-12-25) chose operations in the server's order instead of a Yjs document. What was open is measured in the first part of the building tasks (RT-01.9, RT-06.8).",
  },
  {
    key: "UPKEEP-01",
    title: "Keep dependencies up to date",
    phase: "Phase 0",
    labels: ["dependencies", "task"],
    body: "Collects Dependabot updates. Dependabot pull requests use this issue's number in their commit prefix.",
  },
];
