# Part 1: Links with text

## Goal

A link with SQL, DBML or a GitHub address opens a new diagram (PG-04.1, PG-04.2, PG-04.5, PG-04.6).

## Read first

1. This plan's README.
2. PG-04 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`) and D22 in `docs/plans/04-decisions.md`.
3. The files the Code section names.

## Known facts

- `routes/+page.svelte` handles addresses in `afterNavigate`: a driver link first (`startDiagramFromDriverLink`), then `?new`, then reopening the last diagram. Each takes its parameter off the address before it does anything.
- `dialectOfDriverLink` (`driver-link.ts`) reads `?driver=` and answers MySQL for an unknown value; with a text in the link an unknown value means detection, with a notice (PG-04.1).
- `createNewDiagram` makes a diagram in a short core session; with the place `later` it gives the bytes unsaved, which `OpenedFileHandOff` (`opened-files.ts`) carries to `/d/<id>`, where `controller.openFile` opens them. Nothing is stored until the first Save.
- `CoreSession.parseImport` and `applyImport` read and apply; `editor-import-source.ts` shows how the editor calls them. SQL and DBML without positions are laid out by the core on applying (CV-06.3).
- `parseGithubAddress`, `findGithubSchemaFiles` and `fetchGithubFile` (`features/import-export/`) read GitHub; a repository can have several schema files, which the import dialog lets the person pick (IM-16.2).
- Server mode creates a diagram with `POST` at once (`createServerDiagram`); PG-04.4 wants a draft the first Save creates. Check that `ServerStorage` takes a first save of a diagram it never loaded, and that autosave does not make it one (PG-17.4).
- On a server a signed-out visitor is redirected before the app runs, and a browser keeps the hash over a redirect: `/login` gets it (D3).

## Code

Files: `apps/web/src/lib/features/diagram-links/` (new: `diagram-link.ts`, `open-diagram-link.ts`, `link-problem-dialog.svelte`, `opened-link-log.svelte`), `routes/+page.svelte`, `features/diagrams/opened-files.ts`, `features/shell/diagram-editor.svelte`, `i18n/diagram-link-messages.ts` (new).

1. **Reading a link** (`diagram-link.ts`, pure): the hash and the query give `{ kind: "ddl" | "dbml" | "gh", text, dialect: Dialect | null, unknownDriver: string | null }`, null when the hash is empty, or a problem: no known key, two keys, a broken percent encoding or an empty text. `+` stays a plus. `patch` is a known key that part 5 builds; until then it is the same problem as an unknown one.
2. **On entering** `/` a hash wins over `?driver=` alone, `?new` and reopening the last diagram. The hash and the driver leave the address with `replaceState` before anything is read (PG-04.5). A hash changed while the page is open counts too.
3. **Opening** (`open-diagram-link.ts`, loaded on demand): a short core session makes the diagram ("Untitled diagram" or the dialog's default name; the file's name for GitHub), reads the text as SQL or DBML in the given or the detected dialect, applies it and gives the bytes to the editor as an unsaved file, in both modes (PG-04.4). `create` needs a dialect before the text is read: read it once to detect, then create in that dialect. A page state says that the link is being opened.
4. **The log** (PG-04.1): the editor shows the counts, warnings and skipped statements of the reading once, in a dialog built from the import dialog's Review pieces, only when there is a warning or a skipped statement; otherwise a toast with the counts.
5. **Problems** (PG-04.5): text that cannot be read shows its message with line and column, text over the limit its own (PG-04.6), a wrong link "This link could not be opened.", GitHub its messages (IM-16.5). None creates a diagram, and closing leaves the list.
6. **GitHub** with several schema files: the import dialog opens on a new diagram with the address filled in, so the person picks there; one file is opened at once.
7. **Signed out on a server** (D3): `/login` keeps the hash, and signing in goes to `/` with it, so the link opens then.
8. **Tests**: Vitest for reading links (every key, encodings, `+`, line breaks, two keys, unknown driver) and for opening with the real core; `diagram-links.spec.ts` on the static build and one in `tests/server/`: each kind of link, `?driver=`, reload opens no second diagram, nothing in browser storage or on the server before Save, the marker string in no request's address or body (PG-04.6), 10 MB refused.

## Steps

1. `git pull` on `feat/links-and-tools`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-04.1, PG-04.2, PG-04.5 and PG-04.6 have tests, and PG-04.4 for the static build and signed in.
- A reload after a link opens nothing new.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No request holds the link's text.
- Tick this part in README Status and rewrite README Handoff.
