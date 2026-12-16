# Part 5: the launchpad

## Goal

New diagram on the server build's start page opens a dialog with the name, the dialect (MySQL by default) and how to start (Empty, Import SQL, Open a file); Create stays disabled while the name is empty after trimming; Create with Empty creates the document on the server (`POST`, revision 1) before the editor opens `/d/<id>`, which shows the "Start your diagram" card unless it was hidden in that browser; a failed create keeps the dialog open with the reason and the values (DM-07.1, DM-07.2, DM-07.6).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-07.1, DM-07.2, DM-07.6 and CV-24.1; `docs/plans/11-ui-architecture.md` (Dialogs and flows: New diagram).
3. `apps/web/src/routes/+page.svelte`: `createDiagram`, `saveNewDiagram` (about lines 168 to 245), `newDiagramPlace`, the `NewDiagramDialog` at about line 439, the `isServerMode` blocks.
4. `apps/web/src/lib/features/diagrams/new-diagram-dialog.svelte` (the form, name and dialect radios, `canCreate`, `isCreating`) and `create-new-diagram.ts` with its test.
5. `apps/web/src/lib/storage/server-storage.ts`: `save` (a diagram it never loaded is a `POST`, revision 1) and `#request` (a `StorageError` with `offline` or `failed` and the server's message).
6. `apps/web/src/lib/i18n/en.ts`, `newDiagramDialog`; `apps/web/tests/server/diagram-steps.ts` and `diagrams-saving.spec.ts` (how server tests sign in, store and read diagrams).

## Known facts

1. The static start page's New diagram (`create-new-diagram.ts`, the new diagram dialog) asks for a place; in server mode the launchpad replaces that dialog (D2).
2. In server mode `storage.diagrams` is a `ServerStorage`, so today's `createNewDiagram` with place `browser` already sends the `POST`; what is wrong is the dialog (it describes a browser or file place) and the failure (a toast, while DM-07.6 wants the reason inside the open dialog).
3. Import SQL and Open a file are part 6's (DM-07.3 to DM-07.5): this part shows the three choices and builds Empty; the other two choices are visible and selectable, and part 6 gives them their behavior. Until then Create with them does nothing but keep the dialog open (no request).
4. The "Start your diagram" card (CV-24.1) already shows on any empty diagram the editor opens and remembers Hide per browser; the launchpad needs no change there, only the DM-07.2 Playwright test that checks it appears.
5. The start page's "No diagrams yet" state is DM-01.4 (another task); do not change it here beyond what the New diagram button needs.

## Code

1. `create-new-diagram.ts`: add a server mode function next to `createNewDiagram` (keep the static one as it is):
   ```
   /** Server mode (DM-07.2): makes the empty diagram in a short core session and creates it on the server (POST, revision 1); throws the storage's error. */
   export async function createServerDiagram(options: {
     diagramName: string; dialect: Dialect;
     startSession: () => Promise<CoreSession>; storage: StorageAdapter; now: () => string;
   }): Promise<string>   // the new diagram's id
   ```
   Same steps as `createNewDiagram`'s browser branch (create, summary, serialize, `storage.save`), no persistence and no file link, `session.close()` in `finally`. Tests in `create-new-diagram.test.ts`: `DM-07.2 createServerDiagram creates the trimmed name and the dialect on the server and returns its id` (a fake storage recording `save`), `DM-07.6 createServerDiagram passes on the storage's error`.
2. New `apps/web/src/lib/features/diagrams/launchpad-dialog.svelte` (server mode's New diagram; copy `new-diagram-dialog.svelte`'s form, inputs and classes):
   ```
   type DiagramStart = "empty" | "import_sql" | "open_file";
   Props: isOpen, onClose, onCreate: (choice: { diagramName, dialect, start }) => Promise<string | null>
     // resolves null when created (the page navigates), or the reason to show
   state: diagramName (default name), dialect (newDiagramDialects[0], MySQL), start ("empty"),
          isCreating, problem: string | null (cleared when the dialog opens and on each Create)
   canCreate = diagramName.trim() !== "" && !isCreating
   markup: Title "New diagram"; Description (one line, server wording); Name; Database radios;
           a fieldset "Start with" with three radios (Empty, Import SQL, Open a file (.dbts.json));
           problem in a role="alert" line above the buttons; Cancel and Create (disabled unless canCreate)
   ```
   Values stay as typed after a failure (do not reset on `problem`). Strings in `en.ts` under a new `launchpad` group (title, description "An empty diagram or a start from SQL or a file, saved on this server.", startLabel, starts { empty, import_sql, open_file }, notCreated).
3. `+page.svelte`: in server mode render `LaunchpadDialog` instead of `NewDiagramDialog` (static mode unchanged). Its `onCreate`: for `start === "empty"` call `createServerDiagram` with `storage.diagrams`, `startSession`, `currentTimeIso`; on success set `isNewDiagramOpen = false` and `goto(resolve("/d/[id]", { id }))`, return null; on an error return its message (`(error as Error).message`, the storage's words: unreachable, or the server's message). For the other two starts return null without doing anything yet (part 6). The New diagram link parameter (`openNewDiagramFromLink`) and the driver link keep working in server mode through the same paths (a driver link creates through `createServerDiagram` with the default name).
4. Playwright, new `apps/web/tests/server/diagrams-launchpad.spec.ts` (a fresh server per test, steps from `diagram-steps.ts` and the sign-in steps the other server specs use):
   - `DM-07.1 New diagram opens the launchpad with the name, MySQL chosen and Empty chosen; Create is disabled while the name is only spaces`.
   - `DM-07.2 Create with Empty creates the diagram on the server before the editor opens, and the editor shows Start your diagram`: wait for the `POST /api/diagrams` answer (201, revision 1) before the URL is `/d/<id>`; the card is visible; a reload opens the same diagram; going back, the start page lists it.
   - `DM-07.6 a failed create keeps the dialog open with the reason and the values`: `page.route("**/api/diagrams", ...)` answering 500 with a JSON error message for the `POST` (and once with `route.abort()` for the network case); the dialog stays open, shows the reason, keeps the typed name and the chosen dialect, and the URL is still `/`.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-07.1, DM-07.2 and DM-07.6 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
