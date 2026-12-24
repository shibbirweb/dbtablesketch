# Part 6: The PDF writer

## Goal

The description becomes an A4 file with a cover, contents and a page or more for each table.

## Read first

1. This plan's README and part 5's Handoff.
2. DC-05 and EX-09 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The library is this part's choice (D28 of phase-2-criteria): its license must fit AGPL-3.0, it runs in a browser and a worker without a network, embeds and subsets fonts and writes links. Compare its size with a small writer of our own.
- The font must have the letters of DC-05.3 and a license that allows embedding; characters it does not have are said, not dropped without a word.
- The description (`describeDocs`) is plain data, so it can cross into a worker as it is; `shownDocsName` and the words in `docs-messages.ts` are what the pages say, and the PDF says the same.
- All JavaScript is at 643,723 of 650,000 bytes: the writer and its font are a chunk of their own with a budget of their own, as the code editor's (`codeEditorGzipBytes` on code mode's branch), and a font file is no JavaScript.
- DC-06.4 is reworded by the adviser at the fold: a private diagram's whole Embed entry is disabled with the sentence of SH-02.1, so its own sentence cannot show.
- The speed limit of a save that redraws open docs of 2,000 tables (200 ms) is a guess of part 5: set it from the first CI run by the rule the other budgets have, or make the redraw shorter when it is far from 50 ms.
- Begin with the check runs of the branch's newest commit (the handover after `831f7067`; its push cancels the run of the one before).

## Code

Files: `features/docs/pdf/` (new), `apps/web/package.json`, the licenses check, a PDF reader for tests only.

1. **The choice**, with sizes, in Decisions.
2. **The layout**: cover, contents with page numbers, tables from a new page, header rows repeated, long names and comments wrapped, wide types cut nowhere.
3. **Links** from the contents and foreign keys; fonts embedded.
4. **In a worker**, in steps, with progress and Cancel for a large diagram.
5. **Tests**: Vitest that writes the online shop and reads the file back: pages, texts, fonts, links, and a scope of some tables.

## Steps

1. `git pull` on `feat/docs-view`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DC-05.1 to DC-05.3 and EX-09.2 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The same diagram on the same day gives the same bytes.
- Tick this part in README Status and rewrite README Handoff.
