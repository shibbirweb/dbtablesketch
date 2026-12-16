# Part 3: autosave from the diagram's setting

## Goal

In server mode autosave reads the diagram's `autosave_seconds`: a save about a second after editing stops and at least every `autosave_seconds` while editing goes on (20 on a new diagram); `null` turns it off, so only Save saves and the status says "Unsaved changes" until then; Diagram settings in server mode has the switch and the interval (20 seconds, 1 minute, 5 minutes), applied at once without a reload (DM-03.3, DM-03.4, DM-05.6).

## Read first

1. This plan's README (Rules, Decisions D2 to D5, Handoff: part 2's notes for part 3).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03.3, DM-03.4, DM-05.1 (context only) and DM-05.6; `docs/plans/06-data-model.md`, the `autosave_seconds` row.
3. `apps/web/src/lib/features/diagrams/autosave-timer.ts` (the whole file, 80 lines) and its test.
4. `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`: the options (`isAutosaveOn`, `autosaveQuietMilliseconds`, `autosaveLongestWaitMilliseconds`), `canAutosave`, `noteChange`, `#autosave`, `updateSettings` (around line 819), `saveStatus`.
5. `apps/web/src/lib/state/core-session.svelte.ts` lines 60 to 80 and 460 to 490 (the session's summary fields such as `relationshipStyle`, filled from the core's answer).
6. `apps/web/src/lib/features/diagrams/diagram-settings-dialog.svelte` (the whole dialog: name and line notation today) and `apps/web/src/lib/features/shell/diagram-editor.svelte` where the controller is built (`isAutosaveOn: () => savingPreferences.isAutosaveOn`).
7. `apps/web/src/lib/core/ts-core/defaults.ts` and `crates/dbtablesketch-core/src/defaults.rs` (`autosave_seconds` today `null`, D4), and `packages/core-protocol/conformance/checks/session-checks.ts` (`new starts an empty diagram ...`).

## Known facts

1. Checked 2026-12-16 on `755605c2`: in server mode autosave still follows the browser preference `savingPreferences.isAutosaveOn` (on by default), which server mode no longer shows (D2, D5); the timer's longest wait is fixed at construction (20 s by default).
2. D4: a new diagram's `autosave_seconds` is `null` on both cores, which in format version 6 means off. This part makes it 20 on both (`defaults.ts`, `defaults.rs`) and the conformance check asserts 20, so a new diagram autosaves (DM-03.4: "Autosave is on for a new diagram (`autosave_seconds` 20)"). Fixtures and tests that build a new diagram and compare its settings follow.
3. The session must know the document's `autosave_seconds` live: add it to the session's summary next to `relationshipStyle` (where the core's answer fills it), so a change through Diagram settings or undo takes effect at once (DM-05.6: "without a reload").
4. In server mode the controller's autosave reads the session: on when `autosave_seconds` is a number, with the timer's longest wait at `autosave_seconds * 1000` (the quiet wait stays about a second, as PG-17.1); off when `null`, and then the status says "Unsaved changes" until Save (DM-03.4). The timer gains a way to change the longest wait without a new timer (for example `setLongestWaitMilliseconds`), restarting a running longest wait from the change. Static mode keeps the browser preference and a 20 s longest wait (PG-17).
5. DM-05.6's control, server mode only, in Diagram settings: an Autosave switch and, when on, the interval as 20 seconds, 1 minute or 5 minutes (20, 60, 300); Apply sends one `settings.update` with `autosave_seconds` (a number or `null`) in the same undo step as the other fields (`updateSettings` gains the value). The design preview has no server mode, so this control is server-build only and needs no preview change (DM-05.1's "added to the design preview first" is for the fields both modes show).
6. Tests with a fake clock (`vi.useFakeTimers()`): DM-03.3 counts the saves for a burst of edits (one, about a second after the last) and for 60 seconds of steady editing at `autosave_seconds` 20 (at least three); DM-03.4 checks a new diagram has 20, and with `null` no autosave runs and the status says "Unsaved changes" until Save; DM-05.6 changes 20 to 60 and then off in the dialog and finds the timer follows at once.

## Code

Files: `apps/web/src/lib/features/diagrams/{autosave-timer.ts, autosave-timer.test.ts, diagram-storage-controller.svelte.ts, diagram-storage-controller.svelte.test.ts, diagram-settings-dialog.svelte}` (and a dialog test if one exists), `apps/web/src/lib/state/core-session.svelte.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/core/ts-core/defaults.ts`, `crates/dbtablesketch-core/src/defaults.rs`, `packages/core-protocol/conformance/checks/session-checks.ts`, fixtures that hold a new diagram's settings, `apps/web/src/lib/i18n/en.ts`, this plan's README.

1. The defaults (fact 2) with the conformance check, on both cores.
2. The session field (fact 3), the timer's changeable longest wait and the controller (fact 4).
3. The dialog control (fact 5).
4. The tests (fact 6), named `DM-03.3`, `DM-03.4`, `DM-05.6`.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-03.3, DM-03.4 and DM-05.6 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
