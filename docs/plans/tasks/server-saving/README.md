# server-saving Saving and new diagrams in server mode (#110 DM-03, #107 DM-07, #112 DM-05.6)

In the server build a diagram lives on the server, so the editor never asks where to save: Save and autosave always go to the server, the save status says so, autosave is a setting of the diagram (`autosave_seconds`, from the next file format version), and New diagram on the start page creates the diagram on the server before the editor opens (the launchpad). Today the server build still shows static mode's places (This device, Browser, Download, Decide later), where "Browser" in fact saves to the server: the owner found it on 2026-12-16. It covers DM-03.1 to DM-03.7 and DM-07.1 to DM-07.6 in `docs/plans/acceptance/02-diagrams-and-storage.md`, and DM-05.6 (the autosave switch in Diagram settings, which DM-03.4 needs).

The pieces so far: `docs/plans/archive/server-storage/` (SV-06: `ServerStorage`, the revision it keeps, autosave on a hidden tab, the conflict question, "not saved"; its D13 to D22), `docs/plans/archive/saving/` (static mode's places, Save as, the first-visit question, autosave: PG-08, PG-09, PG-11, PG-17), and `06-data-model.md` (the `autosave_seconds` row: 20 by default, `null` off, the next `format_version`).

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue server-saving part N from docs/plans/tasks/server-saving/README.md.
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
| Worktree | `worktrees/server-saving` (beside `worktrees/docker-image`, owner 2026-12-16: parallel worktrees for independent tasks) | 2026-12-16 |
| Branch | `feat/server-saving` from `origin/develop` at `f35767a0`; each part pulls it first | 2026-12-16 |
| Commits | `<type>:[#110] summary` (DM-07's parts may name `#107`, DM-05.6 `#112`) | 2026-12-16 |
| Pull request | #773 (draft; part 7 marks it ready) | 2026-12-16 |
| CI | every part | 2026-12-16 |
| Issues | #110 (DM-03), #107 (DM-07), #112 (DM-05); part sub-issues #766 to #772 under #110 (label `part`) | 2026-12-16 |
| Criteria | DM-03.1 to DM-03.7, DM-07.1 to DM-07.6, DM-05.6 (tests name them; the adviser ticks them at the fold) | 2026-12-16 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/server-saving`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 32 runs) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1 (the 1 MiB import at about 1,100 to 1,200 ms on a slower runner kind), RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and the core's auto layout timing test on macOS. A part that adds or renames a CI job says so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Test passwords built at run time (CodeQL flags literals). Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]`; Vitest and Playwright tests name them in the title.
- The app: the editor matches the design preview (`/d/online-shop`); new UI (the conflict dialog, "Not saved") uses the shared components in `apps/web/src/lib/features/canvas-ui/` and `@dbtablesketch/ui`, strings in `lib/i18n/en.ts`, design tokens only. Static mode behaves as before: every change keeps the static build's tests green.
- Playwright tests against the server go in `apps/web/tests/server/<area>-<feature>.spec.ts`, each test on its own fresh server (`server-fixture.ts`). Never run Playwright locally; CI's `server e2e` job runs them.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`. App: the changed package's Vitest and `bun run check`.
- The file format: a new `format_version` changes both cores together (`packages/file-format` and `crates/dbtablesketch-core/src/file_format`), with an upgrade step on each side, the schema, the fixtures both read and `bun scripts/ci/generated-protocol-types.ts` passing; never edit an existing upgrade step.
- Static mode behaves as before (PG-08, PG-09, PG-11, PG-17 keep passing); server-only UI is shown with `isServerMode`.
- No user-visible change until part 7, which adds the `CHANGELOG.md` lines. Never read a file through a path with a glob or `..` outside the worktree. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/server-saving/`.

## Shared result files

- `packages/file-format/` and `crates/dbtablesketch-core/src/file_format/`: part 1's format version 6.
- `apps/web/src/lib/i18n/en.ts`: each part's strings.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-format-version-6.md` | opus | #766 | Format version 6: `autosave_seconds: null` means autosave off; the 5 to 6 upgrade turns an older `null` into 20, keeps an integer; both cores, the schema and the fixtures (DM-03.5) |
| 2 | `part-02-save-to-the-server.md` | opus | #767 | In server mode Save always saves to the server and never asks where; no request without changes; Save as, the save-place question and the File menu's autosave switch hidden; the status words (DM-03.1, DM-03.2) |
| 3 | `part-03-autosave-setting.md` | opus | #768 | Autosave timed by the diagram's `autosave_seconds` (20 on a new diagram), off means only Save saves; the switch and interval in Diagram settings in server mode (DM-03.3, DM-03.4, DM-05.6) |
| 4 | `part-04-leaving-and-one-save.md` | opus | #769 | Leaving the editor inside the app saves first or asks, as autosave is on or off; one save at a time with the answered revision (DM-03.6, DM-03.7) |
| 5 | `part-05-launchpad.md` | opus | #770 | New diagram in server mode: name, dialect, Empty, Import SQL or Open a file; Create with Empty creates the diagram on the server and opens it; a failed create keeps the dialog (DM-07.1, DM-07.2, DM-07.6) |
| 6 | `part-06-launchpad-import-and-files.md` | opus | #771 | Create with Import SQL and with Open a file, and files dropped on the start page (DM-07.3, DM-07.4, DM-07.5) |
| 7 | `part-07-saving-on-the-server-build-and-ready.md` | opus | #772 | Playwright on the server build for the save status and saving (DM-03.2 and what the earlier parts left to it), the CHANGELOG lines and the pull request ready |

## Status

- [x] Plan drafted 2026-12-16.
- [x] Part 1 Format version 6 (DM-03.5)
- [x] Part 2 Save to the server (DM-03.1, DM-03.2)
- [x] Part 3 Autosave setting (DM-03.3, DM-03.4, DM-05.6)
- [ ] Part 4 Leaving and one save (DM-03.6, DM-03.7)
- [ ] Part 5 Launchpad (DM-07.1, DM-07.2, DM-07.6)
- [ ] Part 6 Launchpad import and files (DM-07.3, DM-07.4, DM-07.5)
- [ ] Part 7 Saving on the server build and ready (DM-03.2)

## Decisions

- D1 (2026-12-16, adviser): DM-03, DM-07 and DM-05.6 are one task: they are the server build's saving, which the owner found confusing (static mode's places shown on the server). "The dashboard" in DM-07 is the start page `/` of the server build until DM-01 builds the dashboard there (as the instance-settings plan's D5).
- D2 (2026-12-16, adviser): in server mode the editor's only save place is the server. Save as, the first-visit save-place question (PG-11.4), the new diagram's place choice and the File menu's autosave switch (PG-17.2) are not shown there; the autosave switch is Diagram settings' (DM-05.6). A file of the diagram is still one Export (JSON) away, and File > Make a copy stays (it creates the copy on the server through `ServerStorage`).
- D3 (2026-12-16, adviser): the next file format version is 6 (`06-data-model.md`, `autosave_seconds`; DM-03.5, decided 2026-12-12). Static mode ignores `autosave_seconds` and keeps its File menu switch (PG-17.2).
- D4 (2026-12-16, part 1): part 1 changes only the format, not what a new diagram holds: `defaultSettings` (`apps/web/src/lib/core/ts-core/defaults.ts`) and `default_settings` (`crates/dbtablesketch-core/src/defaults.rs`) still give `autosave_seconds: null`, which in version 6 means off. Part 3 makes both 20 ("20 on a new diagram"), together, with the conformance check `new starts an empty diagram ...` (`packages/core-protocol/conformance/checks/session-checks.ts`) asserting it. Reason: the part's Code section did not list the defaults, and the change reaches every new-diagram test, which part 3 owns.
- D6 (2026-12-16, part 3): the session learns `autosave_seconds` from `diagram.summary`, which gains the field on both cores (`DiagramSummaryResult`, regenerated TypeScript; the Rust struct drops `Eq` for the `f64`). In server mode the controller ignores its `isAutosaveOn` option and reads the session; a new option `autosaveSecondMilliseconds` (1000, tests shorten it) sets how long one of `autosave_seconds` lasts. The server build's Playwright steps store the online shop with `autosave_seconds` 20 (`apps/web/tests/server/diagram-steps.ts`), since the preview's file has `null`, which in format 6 is autosave off. The Diagram settings control is a checkbox named Autosave with three radio intervals, as the dialog's line notation radios and the Preferences autosave checkbox look; static mode never sends `autosave_seconds` from the dialog.
- D5 (2026-12-16, part 2): server mode also leaves out Preferences (the editor's File > Preferences and the start page's button), since the dialog holds only static mode's new diagram place, first-visit question and autosave, all hidden by D2. Ctrl/Cmd+Shift+S does nothing in server mode (Save as is not registered). The memory warning's "save to a file" action opens Export there instead of Save as. A file opened in server mode is never linked (Save writes only the server). A Save with nothing to send still shows the "Saved" toast, with no request.

## Handoff

- Done: part 3 (on top of parts 1 and 2). A new diagram has `autosave_seconds` 20 on both cores (`apps/web/src/lib/core/ts-core/defaults.ts`, `crates/dbtablesketch-core/src/defaults.rs`), asserted by the conformance check `new starts an empty diagram ...` (`packages/core-protocol/conformance/checks/session-checks.ts`). `diagram.summary` answers `autosave_seconds` on both cores (`session/requests.rs`, `request_types.rs`, `ts-core/requests/session-requests.ts`, generated `DiagramSummaryResult.ts`); `CoreSession.autosaveSeconds` follows it after every change, undo and open. `AutosaveTimer.setLongestWaitMilliseconds` changes the longest wait, restarting a running one from now. `DiagramStorageController`: in server mode autosave is on when `session.autosaveSeconds` is a number, with the longest wait `autosaveSeconds * autosaveSecondMilliseconds`; `followAutosaveSetting()` applies a changed setting at once (off cancels the timer, on with unsaved changes starts it) and runs from `noteChange`, before `retryLater`, after `updateSettings`, and from an `$effect` in `diagram-editor.svelte` on `session.autosaveSeconds` (undo, redo). `updateSettings(name, relationshipStyle, autosaveSeconds)` sends one `settings.update` (line notation and, in server mode only, `autosave_seconds`) in the same undo step as the name. `DiagramSettingsDialog` takes `isOnServer` and shows the Autosave checkbox and the 20 seconds, 1 minute, 5 minutes radios there (strings `diagramSettings.autosave`, `autosaveHint`, `autosaveIntervalLabel`, `autosaveIntervals`). The static mode `$effect` that stops autosave when the File menu switch is off now runs only in static mode.
- Tests: `autosave-timer.test.ts` "DM-05.6 a new longest wait takes effect at once ..."; `diagram-storage-controller.svelte.test.ts` DM-03.3 (fake clock: one save after a burst, at least three in 60 s of steady editing), DM-03.4 twice (a new diagram has 20 in its settings; with `null` no autosave in 150 s and "Unsaved changes" until Save, which stores `null`), DM-05.6 twice (20 to 60 to off to 20 on a fake clock, one undo step for name, notation and autosave; static mode sends no autosave change). Server-mode controller tests that wanted autosave off now open `blogWithAutosaveOffText`; the `isAutosaveOn` option is dropped from server tests. A mutation (the timer ignoring a new longest wait) failed both DM-05.6 tests.
- Local checks: the app's whole Vitest (914 passed), `packages/core-protocol` and `packages/file-format` Vitest, `bun run check`, `cargo fmt --check`, clippy, `cargo test -p dbtablesketch-core` and `-p dbtablesketch-server`, then `cargo clean`. The WASM modules were rebuilt locally (`PATH=~/prefetch/dbtablesketch/server-saving/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin:$PATH bun run build:wasm` in `apps/web`). CI: see the head commit's check runs.
- For part 4: autosave on or off is `controller.canAutosave` (server mode reads the diagram's setting), so "leaving saves first or asks" can branch on it. One save at a time is not enforced between Save and autosave yet: a manual `save()` and the timer's `#autosave` can still overlap (the DM-03.2 test opens a diagram with autosave off to avoid it).
- For part 7's Playwright on the server build: Diagram settings shows Autosave (checked on a new diagram) with "20 seconds" chosen; unchecking and Apply then an edit leaves "Unsaved changes" (no `PUT` after a few seconds); File > Diagram settings in static mode shows no Autosave.
- Left: parts 4 to 7. The start page's New diagram dialog still asks for a place in server mode (part 5).
- Decisions: D6.
- Files: `apps/web/src/lib/features/diagrams/{autosave-timer.ts, autosave-timer.test.ts, diagram-storage-controller.svelte.ts, diagram-storage-controller.svelte.test.ts, diagram-settings-dialog.svelte}`, `apps/web/src/lib/state/core-session.svelte.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/core/ts-core/{defaults.ts, requests/session-requests.ts}`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/server/diagram-steps.ts`, `crates/dbtablesketch-core/src/{defaults.rs, protocol/request_types.rs, session/requests.rs}`, `packages/core-protocol/{conformance/checks/session-checks.ts, src/generated/DiagramSummaryResult.ts}`, this README.
- Open questions: none.
