# Part 1: Source, Options and Review

## Goal

The import dialog has the steps Source, Options and Review, on both pages, and loses nothing it could do (IM-14).

## Read first

1. This plan's README.
2. IM-14 and IM-01 to IM-04 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `import-dialog.svelte` shows everything in one scrolling page: the source, the format and dialect, the counts with the log, the clashes, with Read for a pasted text and Import at the end. `import-flow.svelte.ts` keeps the state; a newer read drops an older one, and closing discards the reading.
- Ways in: File > Import and Mod+I, a file dropped on the editor (`readFileBytes`), and server mode's New diagram, which hands its dropped file to the dialog (`openPendingImport` in `diagram-editor.svelte`).
- About 17 end-to-end specs and the performance suite go through the dialog, most of them by the helpers in `tests/e2e/import-dialog-pages.ts` (`choosePastedText`, `readPastedSql`, `readUploadedFile`, `importReading`); `core-wasm-*.spec.ts`, `docker-smoke.spec.ts`, `import-speed-pages.ts` and `diagrams-launchpad.spec.ts` have steps of their own.
- The performance test times from choosing the file until the counts show, and from Import until the status bar counts the tables: a person's clicks between them are not counted (PF-03.1).

## Code

Files: `apps/web/src/lib/features/canvas-ui/import-dialog/` (`import-dialog.svelte` split into `import-source-step.svelte`, `import-options-step.svelte`, `import-review-step.svelte` and `import-step-indicator.svelte`; `import-flow.svelte.ts`), `editor-messages.ts`, the tests above.

1. **The flow** has `step: "source" | "options" | "review"` and the moves `goNext()` and `goBack()`. Next on Source reads what is there, unless it is the input already read; it moves to Options when the reading worked, and otherwise stays on Source with the message (IM-14.2), its line and column in it. Read is gone: Next reads.
2. **Source** (IM-14.1): the choices of today; Next is disabled while the source is empty or being read, and says Reading.
3. **Options** (IM-14.3): the format and the dialect with their overrides, and the clashes with their choice only when there are some. A change reads the input again; one that fails says so on this step, with Next disabled and the choices still there to change back.
4. **Review** (IM-14.4): the counts, the log with its lines, the nothing-to-import sentence, and Import in Next's place.
5. **Back** (IM-14.5) keeps every choice. A changed text or file on Source is read again on Next, as detected; an unchanged one keeps the format, the dialect and the clash choice. Closing at any step discards the reading, also one on its way.
6. **A file dropped or handed over** (IM-14.6) opens the dialog on Options, read; one that cannot be read opens it on Source with the message.
7. **Focus and screen readers**: the indicator is a list with `aria-current="step"` and names the steps in words; focus goes to the first control of a step when it opens, Enter in a one-line field goes on, and the step's change is announced once. The dialog keeps its height from step to step where it can, and fits 360 px.
8. **Tests**: Vitest for the flow; `import-steps.spec.ts` for IM-14.1 to IM-14.6 on both pages; the helpers of `import-dialog-pages.ts` take the new steps, so the specs that use them change little; the dialog's steps in `axe-every-screen.spec.ts` in both themes. No existing import test loses what it checks.

## Steps

1. `git pull` on `feat/import-dialog-steps`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The criteria the Code section names have tests on both pages.
- Every existing import test passes through the new steps, on every build.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no test was dropped or made weaker.
- Tick this part in README Status and rewrite README Handoff.
