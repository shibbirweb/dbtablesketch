# Acceptance: Code mode (CM)

Plan: [05-code-mode.md](../05-code-mode.md#user-experience), decision:
[D15](../04-decisions.md#d15-code-mode-dbml-editor), data model:
[06-data-model.md](../06-data-model.md#top-level). Rules: [README.md](README.md).

Phase 2 lets people write the schema as DBML in a code editor beside the
canvas, synced both ways, in static mode, on `/draw` and in server mode
alike. The parser is our own lossless DBML parser in the Rust core, in
`core.wasm`, on `logos` and `rowan` (spike #308,
[findings](../archive/dbml-rs-spike/findings.md)); DBML import (IM-09) and
`#dbml=` links (PG-04.2) read through the same parser, so the parser
criteria below cover them too. The TypeScript core runs only in tests as a
reference (CR-04.12), so core criteria name the Rust core. The code view is
a screen the design preview does not have yet (its Code and Split buttons
are disabled): the design preview gets it first for the owner's look, and
behavior tests run the same steps on both pages.

## CM-01 Split view

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-01.1 Split shows the code editor left of the canvas, holding the diagram's DBML (`dbml.get`), with the left sidebar (NV-01) staying at the far left; Playwright on the editor and the design preview. (#1005)
- [x] CM-01.2 The divider between the editor and the canvas drags, each side keeps at least 280 px, and the editor's width is remembered per user in browser storage (LayoutState, NV-01) and restored after a reload. (#1005)
- [x] CM-01.3 The editor's collapse button hides it and switches the view to Canvas, keeping the canvas zoom and the selection; choosing Split again shows the editor with the cursor and scroll position it had. (#1005)
- [x] CM-01.4 The code editor (CodeMirror 6 and the Lezer grammar) loads only when Code or Split is first chosen: a first load in Canvas view requests no code editor chunk (Playwright lists the requests), and the chunk stays within the `codeEditor` gzip budget in `performance-budgets.json`, checked by `scripts/bundle-size.ts` in the `js` job. (#1005)
- [x] CM-01.5 Preferences > View has "Code editor in Split" with Left (the default) and Right (owner, 2026-12-25). Right puts the editor between the canvas and the right panel; the change shows at once without moving the canvas's zoom, the selection or the editor's cursor, is remembered in this browser in both modes and restored after a reload (Playwright on both pages). (#1070)
- [x] CM-01.6 With the editor on the right the divider works as on the left: dragging it and the arrow keys move it the way they point, each side keeps at least 280 px, the editor keeps the width it had, and Tab and F6 go through the page from left to right (Playwright on both pages). (#1070)

## CM-02 View switch

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-02.1 The top bar's Canvas / Code / Split switch, disabled today with "Code view comes with code mode", is enabled on both pages; each button shows its view and is pressed (`aria-pressed`) while that view shows. (#1005)
- [x] CM-02.2 Code shows the editor in the canvas's place, with no canvas on the page; switching views never changes the document (its revision is unchanged and no unsaved mark appears). (#1005)
- [x] CM-02.3 The chosen view is remembered per user (LayoutState) and restored after a reload and when another diagram opens; the View menu and the command palette list the three views. (#1005)
- [x] CM-02.4 On a read-only diagram (a file from a newer format version, CR-06.3, or a version preview, VH-03) the editor shows the text read-only and says Read only; typing changes neither the text nor the document. (#1005)

## CM-03 Live sync from code

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#how-sync-works-design), coverage: [DBML coverage, Phase 2](../05-code-mode.md#dbml-coverage).

- [x] CM-03.1 The Rust core's lexer and lossless tree give back the source byte for byte: for every fixture of the core's DBML tests (spike #308's 56, copied, and cases from `@dbml/core`'s test inputs, each with its source file noted) the tree's text equals the source, and for every prefix of every fixture, cut at each character boundary, parsing ends without a panic and the tree's text equals the input. (#880)
- [x] CM-03.2 Every Phase 2 construct maps to the document, one fixture each with its expected document (the spike's Coverage list, including `?` sides, `Records` inside and outside a table, the `checks { }` block, index sort order, named sticky notes, escapes in every string form, signed and exponent numbers and `decimal(12, 2)`), and the writer's `every-branch-schema.dbml` parses to the document it was written from (a Rust test). (#880)
- [x] CM-03.3 `write_dbml.rs` writes everything the model holds that DBML can say (checks, records, `?` sides, relationship names and colors, enum value notes, index sort order and expressions), and for every fixture writing its document and parsing the text again gives the same document (a Rust test). (#880)
- [x] CM-03.4 A re-parse keeps the id of every table, column, enum, group, sticky note, relationship and index whose qualified name is unchanged, so positions, sizes, collapsed state and line shapes stay; an object renamed in place (the same block among its siblings, nothing added or removed between the two parses) keeps its id too; a Rust test renames a table and a column and checks their ids and layout. (#880)
- [x] CM-03.5 Typing updates the canvas once typing stops for 300 ms: Playwright types a table with two columns and a `Ref`, the canvas shows them after the pause, and the editor sends one `dbml.edit` for the burst (counted on the worker messages); outside the editor Ctrl/Cmd+Z undoes that pause's change as one step, and the text follows. (#1005)
- [x] CM-03.6 The CI performance job opens a generated 2,000-table DBML text (the spike's shape: 11 columns, indexes and a note per table, two refs per table, groups and sticky notes, about 1.4 MB) in Chrome on `core.wasm`, and a full re-parse and mapping, timed from the `dbml.edit` request to its answer, stays within the `dbmlSync` budget of `performance-budgets.json` (set from the worst CI measurement plus about 10%, never above 300 ms); typing in that text makes no main-thread task over 50 ms (CR-02.2's rule). (#1005)
- [x] CM-03.7 The user's DBML text is saved in the document (`dbml_text`, 06-data-model.md): after typing comments and blank lines, saving and reloading (browser storage in static mode and on `/draw`, SV-06 in server mode) shows the text byte for byte; a diagram never edited in code keeps `dbml_text` null and shows the writer's output; a document whose `dbml_text` reads to a schema other than its own (compared by name) opens with the text written again by the writer and a warning that says so (a Rust test). (#1005)
- [x] CM-03.8 A `Project` block's name and `Note` set the diagram's name and description; its `database_type` is never applied while editing: a value other than the diagram's dialect gets the notice "This diagram is <dialect>. Change the dialect in Diagram settings." (not an error), and the dialect stays as it was. (#1005)

## CM-04 Live sync from canvas

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#how-sync-works-design).

- [x] CM-04.1 Each canvas command becomes minimal text edits (`dbml.edits`) on a fixture full of comments, blank lines and uneven spacing, one Rust test per command: rename a table or column, change a column's type, toggle `pk`, `null`, `unique` and `increment`, change a default or a note, add and delete a column, an index, a relationship, a table, an enum value, a group member and a sticky note, change a relationship's kind, optional sides and actions, and change a table's color (`headercolor`); after each the text equals the old text byte for byte except the changed lines, and parsing it gives the document the command made. (#1005)
- [x] CM-04.2 Deleting a table, column, index or relationship removes its lines with the comments above it and its comment on the same line, and nothing else; every other comment stays where it was (a Rust test). (#1005)
- [x] CM-04.3 New text is written by `write_dbml.rs` with the indentation of the block's siblings (fixtures indented with 4 spaces and with tabs keep theirs): a new column after the table's last column, a new table after the last `Table` block, a new relationship after the last `Ref`, a new group after the last `TableGroup` and a new sticky note after the last `Note` block, or at the end in the writer's order when there is none. With `dbml_text` null the edits turn the text into the writer's output for the new document. (#1005)
- [x] CM-04.4 Layout commands (move, resize, collapse, shape a line, Reset all positions) change no byte of the text and send no `dbml.edits` (a Rust test). (#1005)
- [x] CM-04.5 In Split, renaming a column in the inspector, drawing a relationship and undoing on the canvas update the editor's text with no pause, and the cursor stays on the text it was on (Playwright on both pages). (#1005)
- [x] CM-04.6 A canvas edit made while typed text waits for its pause loses neither: Playwright types a column, renames a table on the canvas within 300 ms, and both end up in the text and in the diagram (the editor sends its pending changes first, with `editor_revision`). (#1005)
- [x] CM-04.7 While the code has errors (CM-05), canvas commands that change the schema are disabled with "Fix the errors in the code to edit the schema on the canvas."; moving, resizing and selecting tables still work. (#1005)

Later: two people editing the code at once (Phase 3, RT-06).

## CM-05 Errors

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-05.1 Every error has a text range and a message in plain words, never a grammar or token kind name: invalid fixtures (a missing `}`, an unknown setting `[pk, shiny]`, a `Ref` to a missing table and to a missing column, two tables with the same qualified name, two columns with the same name, an unclosed string, a stray character) each give their expected message, line and column (a Rust test). (#880)
- [x] CM-05.2 Errors recover at block boundaries: a fixture with three broken blocks reports three errors, and every block after a broken one is read (a Rust test). (#880)
- [x] CM-05.3 Only what the model cannot hold is an error: valid DBML that `dbml-rs`'s checker refused in the spike (an alias in a `Ref`, several column checks, two expression indexes, `unique` with `type` on one index, `default: null` on a column without `null`, a `[pk]` index on a `pk` column, referenced columns of different types) reads with no error, and type mismatches and missing primary keys show in the Issues panel (EX-12) instead. (#880)
- [x] CM-05.4 Each error is underlined from `from` to `to` with a gutter marker and its message on hover; the error list under the editor shows every error as `<line>:<column> <message>`, a click puts the cursor at its start, the editor's header counts the errors, and with none the list is hidden (Playwright). (#1005)
- [x] CM-05.5 While the code has errors the diagram keeps its last valid state: Playwright deletes a table's `}`, the canvas still shows every table as before, and typing it back applies everything typed meanwhile. (#1005)
- [x] CM-05.6 Phase 5 DBML (`TablePartial`, `DiagramView`, custom properties, inactive refs, front matter, module imports, `Dependency` blocks) stays in the text as written, is not on the diagram, and is marked with the notice "Not shown on the diagram yet", not an error (as IM-09.6 skips it on import). (#1005)

Later: TablePartial, DiagramView, custom properties, inactive refs, front matter, modules and data lineage on the diagram (Phase 5, advanced DBML in [05-code-mode.md](../05-code-mode.md#dbml-coverage)).

## CM-06 Code editor features

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-06.1 The Lezer grammar (colors and folding only) reads every valid fixture of the core's DBML tests with no error node (Vitest); keywords, names, types, strings, numbers, settings and comments get their own token classes, colored from design tokens in light and dark theme. (#1005)
- [x] CM-06.2 Autocomplete offers the top-level keywords at the start of a line, column settings inside a column's `[ ]`, table names in a `Ref` or after `ref: >` and that table's columns after its `.`, and in a column's type place the diagram dialect's types from the core's type catalog plus the diagram's enums (Vitest on the completion source with a document and cursor positions). (#1005)
- [x] CM-06.3 Brackets match, every block (`Table`, `Enum`, `TableGroup`, `Note`, `indexes`, `checks`, `Records`, `Project`) folds, Ctrl/Cmd+F opens find and replace in the editor, and Ctrl/Cmd+/ toggles `//` on the selected lines (Playwright). (#1005)
- [x] CM-06.4 Keys go to the editor while it has focus (NV-09's rule): Delete, Backspace, letters and Ctrl/Cmd+Z, A and F act on the text, and the canvas selection, tool and history do not change; Escape moves the focus out of the editor (Playwright). (#1005)

## CM-07 Jump between code and canvas

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-07.1 In Split, clicking a table on the canvas or in the Tables list scrolls the editor to the table's block and puts the cursor at its name without taking the focus; the canvas table menu's Show in code opens Split when it is not open and focuses the editor there (Playwright on both pages). (#1005)
- [x] CM-07.2 Placing the cursor in a table's block selects that table on the canvas and pans it into view when it is outside (the zoom stays), and in a `Ref` selects that relationship; moving the cursor inside the same block pans no further. (#1005)

## CM-08 Format document

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-08.1 Format indents with two spaces per level and spaces settings and refs as `write_dbml.rs` writes them, keeps every comment and every token other than whitespace in order and at most one blank line between blocks; parsing before and after gives the same document, formatting the writer's output changes nothing, and formatting twice equals formatting once (a Rust test over every fixture). (#1005)
- [x] CM-08.2 Shift+Alt+F in the editor, the editor's Format button and the command palette format the text as one editor undo step, leaving the schema unchanged; while the code has errors Format is disabled with "Fix the errors to format the code." (Playwright). (#1005)

## CM-09 Import fills the editor

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-09.1 After a SQL, Rails or JSON import into a diagram (IM-04, IM-10, IM-11) the code holds the imported objects written by `write_dbml.rs`, placed as CM-04.3 places new blocks, and the text that was there is unchanged byte for byte (a Rust test per format on a diagram with comments). (#1005)
- [x] CM-09.2 Opening a `.dbml` file or a `#dbml=` link as a new diagram keeps its text as the code exactly (comments, formatting and Phase 5 blocks), so `dbml_text` equals it; DBML imported into a diagram with objects is added as CM-09.1 adds other imports. (#1005)
- [x] CM-09.3 In Split, importing SQL shows the new tables in the editor and on the canvas at once, and one undo removes them from both (Playwright). (#1005)

## CM-10 Export the DBML as a file

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-10.1 Export > Code > DBML (EX-11) downloads `<file name>.dbml`, the name made as for `.dbts.json` ([06-data-model.md](../06-data-model.md#file-format-static-mode)), media type `text/plain`, holding the code exactly as the editor shows it, comments included; a diagram never edited in code gets the writer's output. (#1005)
- [x] CM-10.2 The editor's Download button downloads the same file; with errors in the code it still downloads the text as written and says how many errors it has. (#1005)
- [x] CM-10.3 Exporting a fixture's diagram and importing the file into an empty diagram (IM-09) gives the same schema (names, types, settings, relationships, enums, groups, sticky notes, checks, records), ids and layout aside, for every fixture (a Rust test). (#1005)

## CM-11 Shareable DBML link

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience). Opening the link is PG-04.2's; this feature makes it.

- [x] CM-11.1 Copy DBML link, in the editor's menu and the command palette, puts `<app url>/?driver=<dialect>#dbml=<url-encoded code>` on the clipboard; opening it (PG-04.2) makes a new diagram whose code is the text byte for byte and whose schema equals the source diagram's, layout aside (Playwright on both builds). (#1005)
- [x] CM-11.2 A link that would pass 64000 characters (PG-07.2's limit) is not made: the message says the diagram is too large for a link and offers a snapshot link (PG-07) and Save to file. (#1035)
- [x] CM-11.3 A `#dbml=` link's text never reaches the server: Playwright opens one holding a marker string on the server build and finds the marker in no request's address or body (as PG-04.6 does for `#ddl=`). (#1005)

## CM-12 Relationship names and cardinality labels

Phase 2, static and server mode. Plan: [05-code-mode.md](../05-code-mode.md#user-experience). The labels and markers themselves are RL-10's (Phase 1); this feature covers what DBML sets on them.

- [x] CM-12.1 Every `Ref` operator (`<`, `>`, `-`, `<>`) with `?` on neither, either and both sides draws the line ends RL-10.1 and RL-10.2 give its kind and optional sides, labels (`1`, `0..1`, `0..*`, `1..*`) and crow's foot markers, one fixture row per form with its expected ends (Playwright on both pages). (#1005)
- [x] CM-12.2 With lines labelled by name (RL-10.3), a named `Ref` shows its name and renaming it in the code changes the label after the pause; a `Ref` without a name shows the dialect's default naming. (#1005)
- [x] CM-12.3 A `Ref`'s `color` setting colors its line (RL-13), and changing the line's color on the canvas writes `color:` into that `Ref` (CM-04.1). (#1005)

## CM-13 Where relationships are written

Phase 2, static and server mode (owner, 2026-12-25). Plan: [05-code-mode.md](../05-code-mode.md#user-experience), setting: [06-data-model.md](../06-data-model.md#settings) (`code_relationships`). DBML can say a relationship as a `Ref` of its own or inline, as a `ref` setting of a column. Code mode reads both already (CM-03.2); this feature chooses what the app writes.

- [x] CM-13.1 Diagram settings (DM-05) has "Relationships in code" with "Separate" (the default, `Ref: posts.user_id > users.id`) and "In the column" (`user_id bigint [ref: > users.id]`), each shown with its example; the choice is saved with the diagram, and a file from before opens with Separate (Playwright on both pages, a Rust test for the upgrade). (#1070)
- [x] CM-13.2 With In the column, a relationship drawn on the canvas, imported or written by the writer goes into the settings of its column on the many side (the "from" side of a one to one or many to many); with Separate it is a `Ref`. Reading the text again gives the same schema for every fixture in both forms (a Rust test). (#1070)
- [x] CM-13.3 A relationship that has a name, a color, a note, an on delete or on update action, or more than one column stays a `Ref` in both choices, since a column's `ref` cannot say them; the setting's hint says so. One in a column that gets such a thing moves to a `Ref` (a Rust test for each). (#1070)
- [x] CM-13.4 Applying the other choice moves every relationship in the code that can take that form, in one undo step with the rest of Apply; every other line and comment stays byte for byte, no relationship changes its id or its line on the canvas, and with errors in the code the choice is disabled with CM-04.7's message (a Rust test, Playwright on both pages). (#1070)
- [x] CM-13.5 Typing either form always works, whatever the setting: what a person types stays in the form they typed until they apply the other choice (a Rust test). (#1070)

## CM-14 The syntax at the top of the code

Phase 2, static and server mode (owner, 2026-12-25). Plan: [05-code-mode.md](../05-code-mode.md#user-experience).

- [x] CM-14.1 The code of a diagram that was never edited in code, an empty one too, starts with a comment that shows how to write a table with columns and their settings, an enum, an index, a note, a group and a relationship in both forms (CM-13); it is at most 30 lines (Playwright on both pages). (#1070)
- [x] CM-14.2 Each example in the comment is right: with the comment signs taken away the text reads without an error and gives the objects it names (a Rust test). (#1070)
- [x] CM-14.3 The comment is ordinary code: it can be changed, folded and deleted, once deleted it does not come back, and a text that the person typed, imported or opened never gets it (a Rust test). (#1070)
- [x] CM-14.4 Showing it changes nothing: the diagram has no unsaved changes and no undo step, and the export (CM-10) and link (CM-11) of a diagram never edited in code are without it (a Rust test). (#1070)
