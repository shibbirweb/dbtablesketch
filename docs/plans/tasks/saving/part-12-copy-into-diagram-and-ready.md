# Part 12: Copy into a diagram and ready

## Goal

Make a copy opens part 3's dialog on the real editor: a new diagram (DM-04.1, as today) or add the content into another saved diagram, with name clashes handled as import does, Keep both or Override (DM-04.2). Then every check passes and the pull request is ready.

## Read first

- `README.md` and Handoff from part 11.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 8 to 13.
- `apps/web/src/lib/features/diagrams/make-diagram-copy.ts` and `create-diagram-commands.ts` lines 100 to 120.
- The files part 3's Handoff names.

## Known facts

- The core's `import.parse` and `import.apply` (with `on_conflict`) merge one diagram file into another (`packages/core-protocol/src/requests.ts`, core-handoff part 4); `CoreSession` has `parseImport` and `applyImport`. Checked 2026-12-06 on `acba9b1`.

- Checked 2026-12-06 on `bf2c3b7`: `create-diagram-commands.ts:210` to `:228` runs `makeDiagramCopy` (a new diagram, DM-04.1) and opens it; `file.makeCopy` is registered at `commands/editor-commands.ts:202` to `:206`. The preview opens `MakeCopyDialog` with `copyTargets` from `storage.diagrams.list()` and, for an existing diagram, toasts `messages.makeCopyDialog.addedTo(name)` and stays (`preview-editor.svelte:233` to `:249`, dialog at `:966`). `MakeCopyChoice` is `{ target: "new" } | { target: "existing"; diagramId; onConflict: ImportConflictChoice }` (`make-copy-dialog.svelte` module script).
- `CoreSession`: `open(bytes, format?, diagramName?)` (`state/core-session.svelte.ts:119`), `parseImport(bytes, format?, dialect?)` (`:171`), `applyImport(importId, onConflict)` (`:192`), `serialize()`, `summary()`. `import.apply` returns `{ revision, created_ids }` and takes an optional `position` (`packages/core-protocol/src/requests.ts:167` to `:173`).
- A saved diagram may be linked to a file (part 5); Make a copy writes only the target's browser copy, so its linked file catches up on its next Save there.

## Code

- Approach: Make a copy on the real editor opens part 3's dialog; "A new diagram" runs `makeDiagramCopy` as today; "Add to a saved diagram" opens the target's saved bytes in a second core session, imports the open diagram's serialized bytes into it with the chosen clash rule (the import dialog's `import.parse` and `import.apply`, IM-03), and saves the target to browser storage. The editor stays on the current diagram and toasts "Added to <name>", as the preview does.
- Files:
  - `apps/web/src/lib/features/diagrams/make-diagram-copy.ts`: add
    ```ts
    type CopyIntoOptions = {
      source: CoreSession;
      startSession: () => Promise<CoreSession>;
      storage: StorageAdapter;
      targetDiagramId: string;
      onConflict: ImportConflictChoice;
      now: () => string;
    };
    /** Adds the open diagram's tables, groups and notes into another saved diagram (DM-04.2). */
    export async function copyIntoDiagram(options: CopyIntoOptions): Promise<DiagramSummary>
    // sourceBytes = await source.serialize({ markSaved: false })
    // target = await startSession(); try {
    //   await target.open(await storage.load(targetDiagramId));
    //   const reading = await target.parseImport(sourceBytes, "dbtablesketch");
    //   await target.applyImport(reading.import_id, onConflict);
    //   summary from target.summary(); bytes = await target.serialize();
    //   await storage.save(targetDiagramId, bytes, { id, name, dialect, tableCount, savedAt: now() }) keeping the target's
    //   existing downloadFileName (read it from storage.list() first) ; return the summary
    // } finally { target.close(); }
    ```
  - `diagram-commands.ts` / `create-diagram-commands.ts`: `makeCopy()` now opens the dialog through a new option `openMakeCopy` (as `openSaveAs`); a new `makeCopyAs(choice: MakeCopyChoice)`: `"new"` runs today's body; `"existing"` runs `copyIntoDiagram` and toasts `messages.makeCopyDialog.addedTo(summary.name)`, errors toast `messages.makeCopy.notMade` with the message. The sample (no controller) keeps `sampleNotCopied`.
  - `features/shell/diagram-editor.svelte`: `isMakeCopyOpen`, `copyTargets` (from `storage.diagrams.list()` with `linkedFileName` from `storage.fileLinks.list()`, as `openFromBrowser` does), `openMakeCopy()`, and `<MakeCopyDialog isOpen={isMakeCopyOpen} onOpenChange={(isOpen) => (isMakeCopyOpen = isOpen)} {diagramName} diagrams={copyTargets} currentDiagramId={diagramId} onMakeCopy={(choice) => { isMakeCopyOpen = false; void diagramCommands.makeCopyAs(choice); }} />`.
  - Tests: `make-diagram-copy.test.ts` (unit, real core as its DM-04.1 tests do); `apps/web/tests/e2e/saving-copy-into.spec.ts` (new); `new-and-copy.spec.ts`'s DM-04.1 steps choose "A new diagram" in the dialog first.
- Test titles: unit `DM-04.2 the open diagram's tables are added into another saved diagram`, `DM-04.2 Keep both renames a clashing table and Override replaces it`, `DM-04.2 the target keeps its own tables, name and dialect`; e2e (both pages, `sides`) `DM-04.2 Make a copy offers a new diagram or a saved one with name clash choices`; e2e real editor `DM-04.2 Add to a saved diagram puts the tables into it and stays here`, `DM-04.2 Override replaces the saved diagram's table with the same name`, `DM-04.1 A new diagram still makes a copy and opens it`.
- Then the whole plan's checks (step 5): every check on the head commit, CodeQL and performance included. The pull request description (`gh pr edit 480 --body-file`): what saving now does for users; criteria with their test files (DM-04.2, PG-08.8, PG-08.9, PG-09.5 to PG-09.10, PG-11.1 to PG-11.4, PG-17.1 to PG-17.4), decisions D3 to D13 in one line each, the known risk from part 10 (a real Chromium may block the new tab opened after the file window or a Shift drop as a popup), and a test plan as plain bullets (no checkboxes, no em-dash, no AI references). Then `gh pr ready 480`.
- Pattern to copy: `makeDiagramCopy` (`make-diagram-copy.ts:24` to `:68`), the editor import source (`features/import-export/editor-import-source.ts`, parse and apply), the preview's copy flow (`preview-editor.svelte:233` to `:249`).

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. `saving-copy-into.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#111] Make a copy into another diagram`) with Status and Handoff, push, wait for every check, CodeQL and performance included.
5. Write the pull request description (summary, criteria with their test files, decisions D3 to D8, test plan as plain bullets) and run `gh pr ready`.

## Done when

- DM-04.2 has passing tests in CI; every check on the head commit passes; the pull request is ready.
- Handoff lists every criterion of the plan with the test files that cover it, for ticking at the fold, and names any criterion whose wording no longer matches the built behavior (PG-09.2, PG-09.6 and PG-09.8 still say Save to file).

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
