# 11 - UI architecture

Status: draft (2026-11-29), reviewed 2026-11-29 (review changes applied)

How the Svelte app (`apps/web`) is built: routes, the editor layout, the
canvas, state, commands and shortcuts, dialogs, theming, accessibility and
performance rules. It builds on the core interface (`09-core-interface.md`),
the patterns and folders in `10-architecture.md`, and the decisions D5, D10,
D11, D12, D13, D14 and D18.

Features are Phase 1 unless a phase is named next to them.

## Goals

- Works first on the temporary TypeScript core, later on the WASM core,
  with no UI change (D14)
- One app for static mode and server mode (D10)
- Smooth with large diagrams (D11): the UI only renders what is on screen
- Keyboard first, accessible, light and dark themes
- Every action defined once and reachable from menus, toolbar, context
  menus, the command palette and shortcuts

## Technology

| Concern | Choice |
| --- | --- |
| App framework | SvelteKit in single-page mode: `adapter-static`, `ssr = false`, a fallback page for client-side routes (deep links: see below) |
| Base path | from the build (`PUBLIC_BASE_PATH`): `<site base>/app`, `<site base>/next/app` and `<site base>/vX.Y/app` on GitHub Pages (`08-releases.md`), `/` in server mode |
| UI | Svelte 5 runes; shadcn-svelte + Bits UI + Tailwind CSS v4 from `packages/ui`; Lucide icons |
| Canvas | Svelte Flow (`@xyflow/svelte` 2.x) |
| Code editor | CodeMirror 6 (Phase 2, `05-code-mode.md`) |
| Dark mode | `mode-watcher` (MIT), the helper shadcn-svelte's own dark mode docs use |
| Long lists | `virtua` (MIT, Svelte 5 native, no dependencies): tables panel, search results, issue list |
| Tooling | Bun, Vite, Vitest, Playwright (D18) |
| Imports | app modules as `#lib/...` (SvelteKit 3 subpath imports, set in `apps/web/package.json`), shared components as `@dbtablesketch/ui/...` |

Svelte Flow features we use (checked in `@xyflow/svelte` 2.0.3, MIT):
`onlyRenderVisibleElements`, `snapGrid`, `multiSelectionKey`,
`elevateNodesOnSelect`, `panActivationKey`, parent nodes (`parentId`), and
the `Background`, `Controls`, `NodeResizer`, `NodeToolbar` and `EdgeToolbar`
plugins.

Svelte Flow features we turn off, because they change the canvas without
going through the core:
- `deleteKey={[]}`: its default (Backspace) deletes nodes from Svelte
  Flow's own state. Delete and Backspace are our registry commands. An
  empty list, not `null`: 2.0.3 turns `null` into an empty key trigger that
  logs a warning on every key press (found 2026-11-30)
- `disableKeyboardA11y`: its arrow keys move selected nodes straight in its
  store (`moveSelectedNodes` in 2.0.3). Keyboard moves and focus are ours
  (see Accessibility)
- Its selection box (`selectionOnDrag={false}`, `selectionKey={[]}`): the
  lasso is ours, so selection has one source (`SelectionState`)
- `MiniMap`: it only knows the nodes Svelte Flow holds, which are only the
  visible ones; the minimap is ours (Phase 1, CV-04)

### Deep links on GitHub Pages

GitHub Pages serves one `404.html`, at the root of the site, and that file
belongs to the website. Reloading `<site base>/app/d/<id>` would show the
website's 404 page. So:
- The website build writes its root `404.html` with a small script: a path
  under any app (`<site base>/app/`, `<site base>/next/app/`,
  `<site base>/vX.Y/app/`) redirects to that app's root with the rest of
  the path in `?route=` (the hash is kept); every other path shows the
  website's 404 page
- The app reads `route` at start, restores the path with
  `history.replaceState` and routes to it
- Hash routing is not used, because `#ddl=` and the other `#` links (PG-04)
  need the hash
- Server mode needs none of this: the Rust server answers every unknown
  non-API path with the app's `index.html`

## Routes

| Route | Static mode | Server mode |
| --- | --- | --- |
| `/` | local diagram list (browser storage), New, Open file, drop a file (PG-08, PG-09) | dashboard: favorites, sort, diagram cards with thumbnails (DM-01, DM-10, DM-11; Phase 1b); in Phase 3 one place at a time, Personal, a team or Shared with me, with folders (`?team=`, `?folder=`, DM-02, DM-06) |
| `/d/[id]` | editor | editor; `?discussion=<thread id>` opens that thread (DS-02.5, Phase 3) |
| `/d/[id]/docs`, `/d/[id]/docs/[table]`, `/d/[id]/docs/[schema]/[table]` | the read-only docs view (DC-01 to DC-07, Phase 2): from the editor in the same tab and core session, showing unsaved changes; opened on its own it reads the diagram in browser storage and takes no tab lock; a column link ends in `#column-<name>` (DC-04, CO-16) | the same; opened on its own it reads the saved document; answers as the editor does, public or private; a public diagram's docs are `/s/<share id>/docs` (DC-06, D21); the embed form is `/embed/<share id>/docs` (SH-03) |
| `/d/[id]/versions/[versionId]` | a tagged version, read-only, in a new tab, with Restore and Compare with current; reads browser storage and takes no tab lock (VH-03, Phase 2) | the same, from the server (VH-03) |
| `/s/[shareId]`, `/s/[shareId]/docs/...`, `/s/[shareId]/versions/[versionId]` | none | the shared view of a public diagram: read-only canvas and docs, signed out, checked for saves every 30 seconds (SH-01.5, SH-03.6, DC-06.1, Phase 2); its versions by name and date only (VH-06) |
| `/embed/[shareId]`, `/embed/[shareId]/docs/...` | none | the embed: the read-only canvas or docs without the app's chrome, the only pages another site may frame (SH-03, DC-06.3, Phase 2) |
| `/embed/d/[id]`, `/connect-embed` | none | the embed of a private diagram for people with access, and the small window that signs them in for it (SH-05, D24, Phase 3) |
| `/invite` (the token after `#`) | none | an invitation to a team, a diagram or the instance: sign in or create an account, then join (TM-01.3, TM-06, SV-10.2, Phase 3) |
| `/forgot-password`, `/reset-password`, `/confirm-email`, `/unsubscribe` (tokens after `#`) | none | password reset, confirming an address and turning a notification off from a mail (AC-05, AC-06, Phase 3) |
| `/draw`, `/draw/d/[id]` | none: the whole app is the playground | the playground without signing in: the static build's diagram list and editor on browser storage, Save to account (PG-01 to PG-03, D22, Phase 2) |
| `/#ddl=`, `#dbml=`, `#patch=`, `#gh=` (with `?driver=`) | opens a new local diagram from the link, not saved yet (PG-04, Phase 2) | signed in, a draft until saved; signed out, it opens on `/draw`; `/draw#...` opens in the playground |
| `/#snapshot=` | opens a new local diagram from a snapshot link (PG-07, Phase 2) | none |
| `/snapshot/[snapshotId]` | none | a playground snapshot: read-only view of a frozen copy with Open a copy, signed out (PG-07, PG-05, Phase 2) |
| `/tools`, `/tools/sql-to-diagram`, `/tools/dbml-to-diagram`, `/tools/sql-formatter` | the tools list and the quick tools pages, read and formatted in the browser by the core; Create diagram makes a local diagram (IM-12, TL-01, Phase 2) | same, without signing in; Create diagram makes a draft until saved |
| `/login`, `/sign-up`, `/setup` | none | sign in; sign up while the instance allows it; first-run admin setup (SV-03, SV-04, AC-01; Phase 1b) |
| `/settings/...` | app settings (theme, memory panel) | plus account, team and instance settings; Phase 3: `/settings/teams`, `/settings/teams/[teamId]` with its groups (TM-01, TM-02, TM-05), `/settings/users` (SV-10), `/settings/notifications` (AC-06), `/settings/audit` and `/settings/teams/[teamId]/audit` (SV-12) |

Mode and capabilities come from the build (`PUBLIC_APP_MODE=static` or
`server`) plus the core's `hello` capabilities. Server-only UI (share, teams,
discussions, account) is not rendered in static mode.

## Editor layout

```
+--------------------------------------------------------------------------------+
| [logo] File Edit View Help | Diagram name   saved 2m ago | [Canvas|Code|Split] [Share] [avatar] |  top bar
+-----------+------------------------------------------------------+-------------+
| Tables    |  [+Table T] [+Note N] [+Group] [Select|Pan]           | Issues (3)  |
| Inspector |                                                      | History     |
|           |                 canvas (Svelte Flow)                 | Discussions |
| table     |                                                      | Proposals   |
| editor,   |                                                      | AI          |
| columns,  |                                     +-----------+    |             |
| indexes   |                                     |  minimap  |    |             |
|           |                         [- 100% + fit]+-----------+  |             |
+-----------+------------------------------------------------------+-------------+
| MySQL  42 tables  318 columns  57 relations  | 2 warnings |  memory 84 MB (opt-in) |  status bar
+--------------------------------------------------------------------------------+
```

- Top bar: the logo and File > Close go back to the diagram list, asking
  first when there are unsaved changes (PG-08.7); menu bar (NV-05), diagram
  name (click to rename), save state
  (`dirty` event), view switch Canvas / Code / Split (Phase 2), Docs (the
  docs view, DC-07, Phase 2), Share and account (server mode); a public
  diagram shows a Public badge beside its name (DM-09, Phase 2), and Share
  opens Manage access, Copy link, Copy as Markdown and Embed (SH-02). In
  Phase 3 Manage access lists people and groups above General access
  (TM-04), and a person who cannot edit sees a View only or Can comment
  badge beside the name and a read-only editor (TM-03.4)
- Left panel (NV-01, toggle Ctrl/Cmd+Shift+\), resizable, two tabs:
  - Tables: virtualized list of every table with search and locate (NV-02,
    CV-08), built from the light index (which carries names); groups shown
    as folders. The selected table opens in place (owner decision
    2026-11-30: editing should be quick and direct): a pencil to rename
    (TB-03), locate, and one row per column with name and type fields, a
    nullable toggle, the key type (Primary key, Unique, Index, None) and a
    `...` menu (attributes CO-04, comment CO-12, link to another table's
    column, move, delete) (CO-02); under the columns its indexes (IX-03) and the Add
    index (IX-02) and Add column (CO-01) buttons. Enter in a name moves to
    its type, Enter in the last type adds the next column, Ctrl/Cmd+Enter
    adds a column anywhere. Clicking a table on the canvas opens it here
  - Inspector: the selected table's settings (name, color, comment,
    schema, checks CO-20 in Phase 2); a selected group's settings (name,
    color from the group palette, comment GR-08; GR-05.2); with several
    items selected, the bulk inspector (SE-06: move to group, recolor,
    delete, locate)
- Canvas toolbar: add table, note and group (CV-11), select or pan tool
- Bottom right: zoom controls, fit to view (CV-17), minimap (CV-04)
- Right panel, collapsible, one panel at a time. Phase 1 ships the panel
  with Issues only (EX-12); NV-04 adds History in Phase 2, Discussions in
  Phase 3, Proposals and AI in Phase 4
  - Discussions (DS-02, D27, server mode only): the tabs Open and Resolved,
    a thread with its message field, and the unread number on the panel's tab.
    Its code, with the Markdown parser, is loaded when it is first opened;
    before that the editor asks only for the numbers the badges show (DS-03.7)
  - Badges stand on the corner of a table, group or note without changing its
    size, so the core's heights know nothing of them; image export and
    presentation mode draw none (DS-08.3)
  - Message text is drawn as elements from the parser's tree, never through
    `{@html}` (DS-10.3)
- Status bar: dialect, object counts (from `changed.counts`), issue counts
  (click opens Issues), memory panel summary when enabled (PF-02)

Panel sizes, open state and active tabs are remembered per user in browser
storage.

## Canvas

### Nodes and edges

| Svelte Flow type | Renders | Notes |
| --- | --- | --- |
| `table` | header (name, color, comment icon), column rows (name, type, key icon, `?` for nullable, comment icon); the indexes section is in the Tables list only for now (relationships slice, 2026-12-01: the core's table heights have no index rows) | full level of detail; column handles plus table handles (see Anchors); width from the selected table's corner marks and header edges (TB-11.3, the design preview's, not `NodeResizer`) |
| `table-keys` | name, color and key columns only (primary and foreign keys); the node shrinks to those rows, like the design preview's Keys only display (owner, 2026-12-02) | middle level of detail (PF-01) |
| `table-compact` | name and color only | lowest level of detail (PF-01); also used for off-screen relationship ends (stubs) |
| `table-collapsed` | header only | a collapsed table (`layout.tables.collapsed`, CV-12) at the full and keys levels |
| `table-group` | titled region, color | parent node of its tables and notes (GR-01 to GR-08); collapsed groups render as a header only; not named `group`, which is Svelte Flow's built-in type with its own styles (SPIKE-01) |
| `note` | sticky note text, color, font size | `NodeResizer` (SN-04) |
| `relationship` (edge) | right-angle path with rounded corners, labels (`1`, `0..*`) or crow's foot markers by the diagram's `relationship_style` (RL-10), optional name (CM-12, Phase 2) | `EdgeToolbar` for the relationship popup (RL-03): kind, optional sides, on delete / update, swap, delete |

### Anchors

- Every table node has table handles on its left and right sides, at the
  header; they only anchor lines and are never shown (CV-19.1). `table`
  nodes also have one handle per column on each side, and `table-keys`
  nodes per key column, drawn as the design preview's connection dots:
  round, a ring in the card color, 10 px on screen at every zoom (the
  canvas sets `--canvas-zoom`), shown on hover, on the selected table and
  while a line is drawn
- A line's ends come from the node's position and our row geometry (header
  34, row 26 from the table's top, as the preview computes them), not from
  the handles Svelte Flow measures in the DOM, which sit a pixel lower
  (CV-19, 2026-12-02)
- A relationship end attaches to its column's handle when that column is
  drawn, otherwise to the table handle: non-key columns at the keys level,
  every end at the compact level, on collapsed tables and on stubs
- Members of a collapsed group are hidden, so their relationship ends
  attach to the group header's handles (GR-03.2); a relationship between
  two members of the same collapsed group is hidden with them
- The UI picks the handle from the render data it holds; when the level of
  detail changes, edges are rebuilt with the new handle ids
- Drawing a relationship (RL-01) needs column handles, so it works at the
  full level only; at lower levels the toolbar hint says to zoom in

### What is rendered

- The UI sends `viewport.set` with the view rectangle plus a margin of half
  a screen on each side, so panning does not show empty space (CV-03.2).
  During pan and zoom it is sent at most every 100 ms, plus once when the
  gesture ends, and only once the view (with a quarter screen to spare)
  leaves the rectangle last asked for or the level of detail changes, so a
  pan asks again about every quarter screen (PF-01.4, 2026-12-02). The
  canvas size comes from a resize observer: a pan never reads the layout
- The core answers with render data for objects in that rectangle, every
  relationship touching them, and, for a relationship whose other table is
  outside, that table as a stub (compact render data). Svelte Flow only
  draws an edge when both nodes are in its store, so stubs keep long lines
  visible. `onlyRenderVisibleElements` stays on as a second guard
- When a table enters the rectangle, its full render data replaces the stub
- Objects that leave the rectangle are dropped from `RenderCache`
- Level of detail, three levels (decided 2026-11-29): full `table` above
  50% zoom, `table-keys` from 25% to 50%, `table-compact` below 25%. The
  UI owns the cut-offs (one constants file; 50% and 25%, confirmed by SPIKE-01) and sends
  `detail` in `viewport.set`, so neither core repeats them
- Groups: the document stores absolute positions for every object. Svelte
  Flow wants a member's position relative to its parent group and parents
  before children in the node array, so the canvas adapter converts both
  ways. A group is included whenever one of its members is in the rectangle
- The minimap (CV-04, Phase 1 since 2026-12-01) is our own small canvas
  drawn from the light index; it shows the whole diagram and the current
  view. It is one shared component (`canvas-ui/canvas-minimap.svelte`,
  sizes in `canvas-ui/minimap-geometry.ts`) that both canvases dock above
  their controls, each passing its shapes with their theme colors and its
  view rectangle. Under Keys only or Table names only the bounds and group
  regions follow the tables as drawn (the index's `keys_h`, or the header),
  as the design preview's do. A click or drag on it puts that point in the
  middle of the view at once (`ViewportState.jumpTo`, no glide)
- The grid is dots or lines (CV-02.3), a per-user view choice kept in
  `LayoutState` like Snap to grid and Show comments. The lines are the
  canvas's background; the dots are one shared component
  (`canvas-ui/dot-grid.svelte`) that both canvases place behind the diagram
  with the screen point of the diagram's 0, 0, so both draw the same dots
- First-run tips (CV-24): an editable diagram with no tables shows the
  "Start your diagram" card in the middle of the canvas, one shared
  component (`canvas-ui/canvas-tips.svelte`) whose Table and Keyboard
  shortcuts buttons each canvas wires to its own commands. Hiding it is a
  per-user choice kept in `LayoutState` (`areCanvasTipsHidden`), so both
  pages share it
- Fit to view, the lasso, Select all (SE-02) and keyboard navigation use the
  light index, so they see every object, not just the rendered ones

### Design preview parity (CV-19, owner 2026-12-02)

- The design preview (`features/design-preview/`, `/d/online-shop`) is the
  reference look and behavior. Every canvas feature the real editor builds
  matches the preview's version of it; Svelte Flow parts (handles,
  `NodeResizeControl`, selection) are restyled to the preview's look, never
  left at their defaults
- Matching means: the preview's node markup and Tailwind classes (copy
  them), round 10px connection dots that keep their size at every zoom,
  table handles beside the header never shown, the selected table's border,
  ring and corner marks, and new tables colored by the default table color
  (TB-04.3), never grey
- Pixel perfect (owner, 2026-12-02): a Playwright comparison (CV-19.3,
  CV-19.4) opens both preview samples, the 17-table online shop
  (PostgreSQL) and the Blog (MySQL), in the real editor from fixtures built
  from `design-preview/sample-schema.ts` and `sample-blog.ts`, and compares
  element screenshots of both in the same run, light and dark (no stored
  baselines, so Linux and macOS both pass). Only anti-aliased edge pixels
  may differ. A canvas pull request that changes the look keeps it green
- Every feature works: each preview feature (35 added in #386, listed in
  `PROGRESS.md` under Design preview) has criteria with tests; the
  preview's behavior, shortcuts and wording are the spec
- Stable and fast: the preview draws every object at once, which only works
  for its 17 tables. The real canvas rebuilds each feature inside the
  viewport path (culling, levels of detail, the light index for the
  minimap, snap guides, Select all, focus mode and search dimming), and
  PF-01.4 and PF-01.5 hold at 500 and 2,000 tables in CI
- Shared pieces the preview changed (owner approved, #386): the neutral
  dark theme in `packages/ui/src/theme.css` (and the website's copy), and
  two optional shell slots, `dialectControl` on `editor-status-bar.svelte`
  and `afterViewSwitch` on `editor-top-bar.svelte`; the real editor uses
  them for DB-14 and Present (CV-20)
- The owner may add features to the preview first, as the design for the
  real canvas; each one gets criteria and a comparison when the real canvas
  builds it
- The comparison (built 2026-12-02, `tests/e2e/design-parity.spec.ts`,
  fixtures in `tests/design-parity/`): two browser contexts at 3000 by 1800
  and one device pixel per CSS pixel; the real editor's saved view puts the
  diagram at the same place on screen as the preview's scroll, at 100%,
  50% and 25% (the real keys level against the preview's Keys only
  display, owner 2026-12-02); each table and line is clipped from both and
  compared with pixelmatch (color threshold 0.02, anti-aliased pixels left
  out, at most 4 more pixels per object when each touches a detected
  anti-aliased one). Each table, and at 100% each line SVG, gets its own
  layer in both pages, since the same paths round differently in Svelte
  Flow's transformed layer than in the preview's scaled one. States: a
  hovered and a selected table, a selected line with its grip, and its
  popup (compared as an element, and its place beside the line)
- Left out of the per-object comparison (hidden in both pages, listed in
  `design-parity-pages.ts`): the grid (compared by the whole-canvas audit),
  issue badges (each page counts issues by its own rules, CV-23.1), and the
  canvas toolbar, controls and minimap (each compared in its own test).
  Locked tables, hand-shaped lines, groups, notes, the collapse chevron,
  attribute badges and MySQL `unsigned` are compared
- More states, each in a spec of its own: `design-parity-open-table-header.spec.ts`,
  `design-parity-hand-shaped-line.spec.ts`, `design-parity-context-submenus.spec.ts`,
  `design-parity-canvas-controls.spec.ts` and
  `design-parity-presentation-drawings.spec.ts`
- Recorded difference (D7, for the owner): the real index rows (kind,
  columns, name, grip, `...`; IX-02 to IX-05) differ from the preview's
  simpler rows (columns, Unique, Delete); their comparison stays `test.fixme`
- Accepted differences (owner approved): the real canvas keeps 12 table
  colors (TB-04) where the preview's menus offer 6 (2026-12-02); the color
  menus differ by those items and are compared on what both have. At the
  50% level of detail, each corner of a group's dashed border and the folder
  icon in its header may differ by up to 2 pixels each (2026-12-02): the
  preview rasterizes its board in its scroller's own layer, scaled when
  rasterized, while Svelte Flow paints its viewport scaled into the page's
  layer, and Chrome rounds those curves differently. Every way of layering
  the real canvas, its groups or their icons like the preview fixed them but
  moved other objects by more. The comparison accepts only those pixels
  (`acceptedGroupPixels` in `design-parity-pages.ts`); everywhere else at 50%
  and at every other level the objects must match. Add more only with the
  owner's approval
- Shared components (owner, 2026-12-02): the real canvas is built from the
  preview's own code. `features/canvas-ui/` holds what both canvases draw,
  with plain props and callbacks: the table card (`table-card/`, with the
  width rules), the relationship line and its ends, the relationship popup,
  the right-click menu (an item shows only when a canvas passes its action,
  so later slices' items stay out), the several-tables Inspector, the
  shortcuts sheet, the undo message, and the snap guides and lasso (pure
  math in `alignment-guides.ts` and `lasso.ts`, drawn by
  `selection-overlays.svelte`, in a Svelte Flow viewport portal on the real
  canvas). Svelte Flow keeps the viewport and device input (pan, pinch,
  wheel, touch, node drag, culling); each canvas keeps its own data and
  gesture wiring. `tests/e2e/canvas-behavior.spec.ts` runs the same steps on
  both pages, so a behavior difference fails CI, beside the pixel
  comparison

### Interaction rules

- Dragging and resizing update Svelte Flow locally; one `layout.move` or
  `layout.resize` is sent when the gesture ends (one undo step). Moving a
  group sends the group and all its members (absolute positions)
- After a gesture the node keeps its local position until a `changed` event
  at or after the request's revision arrives; if the request fails, the node
  moves back and a toast explains
- Snap to grid through `snapGrid` (CV-14)
- Selection (SE-01): `SelectionState` is the only source. Node `selected`
  flags are derived from it, clicks update it through `onnodeclick` and
  `onpaneclick`, and `multiSelectionKey="Shift"` makes Shift-click add or
  remove
- Lasso (SE-01): our own overlay. Shift-drag on empty canvas draws it (a
  plain drag pans, as in the design preview; a right-click starts neither),
  hit-tests the light index and highlights what it will select while
  dragging; release sets the selection. Group regions let the pointer
  through until the groups slice, as the preview's do. Several selected
  tables switch the left panel to the Inspector, which lists them
- Snap guides (CV-14.3): while one table is dragged, an edge or center
  within 6 px on screen of another table's (from the light index) lines up
  with it and a dashed guide shows; an axis with no guide snaps to the grid.
  Several dragged tables snap to the grid only, as in the preview
- Clipboard (SE-03): Ctrl/Cmd+C asks the core for `clipboard.copy` and
  writes the DBML (and our JSON as a web custom format where the browser has
  one); Ctrl/Cmd+V reaches the editor as the browser's paste event, which
  needs no permission: text matching the stored copy's DBML pastes it
  exactly, and a paste right after a copy waits for it. Edit > Paste and the
  canvas menu paste the last copy. A paste is one `objects.paste` 24 units
  further each time, and the new tables are selected
- Drawing a relationship: drag from a column handle to a column handle; the
  app sends an `apply` with a `relationship.add` op and the client-made id.
  Column handles show on hover and on the selected table; while dragging, a
  dashed line follows the pointer, every column handle shows and the row
  under the pointer is highlighted. When one end is a primary key, the
  other end is the foreign key (many side); otherwise the column dragged
  from is. The keyboard alternative is the column's `...` menu, Link to,
  which lists the other tables' key columns. Built 2026-12-01: Svelte Flow
  draws the dashed line (`nodesConnectable` at the full level only) but
  never connects (`isValidConnection` is always false); at the drop, the
  column row under the pointer is the target, so the whole row takes the
  drop and empty canvas or the same column makes nothing. Header handles do
  not start a line. A new line is many-to-one (`from_optional` from the
  foreign key's nullable, `to_optional` true) and is selected. Link to is a
  dialog that searches every column with the core's `search`, so it works
  for any table, by keyboard
- Relationship lines (RL-09.1, RL-08, built 2026-12-01): the edge draws its
  own route (`features/canvas/relationship-route.ts`) from where its two
  tables are now (`useInternalNode`), so it follows a dragged table live;
  each end leaves from the side facing the other table (a self-reference
  both on the right). Ends sharing a row meet at its middle, as the design
  preview draws them (owner, 2026-12-02, CV-19; until then they were
  spread over the row and parallel lines turned 16 px apart); a bent line
  keeps clear of every table in view, as the preview routes it. Lines are
  muted grey at 70% and stay under the tables. A line touching a selected
  table is highlighted in blue (CV-09) and nothing is dimmed; the rows at
  both ends of every highlighted line are tinted. A selected line is
  dashed, the dashes running from the foreign key to the referenced column
  (still with reduced motion), with the preview's round grip above the
  tables (Svelte Flow's front layer) and no arrow (RL-04, 2026-12-02)
- Moving a line (RL-09.2): a selected relationship shows a grip at its
  bend point; dragging the grip or the line moves the point in any
  direction, and the route goes through it at right angles (out of the
  table side facing the point, round the tables when the point is above or
  below both), recomputed live. One `layout` change with the new `bend` is
  sent when the drag ends. Double-click the line to reset it. Built
  2026-12-01: the point snaps to the grid when snapping is on, the drag
  follows the pointer on the window (the edge is drawn again when it
  becomes selected), and the bend is sent as `layout.bend`
- Relationship popup (RL-03): opens as a small bar with the kind only; its
  Options button shows the rest, and the choice is remembered. It is placed
  beside the bend point, as near as it can be, where it stays in view and
  covers neither of its own two tables nor the line (other tables may be
  covered), trying further out when the near spots are taken. The spot is
  kept while it stays open (re-chosen only for another line or after a
  bend), and expanding keeps the bar in place when the whole popup fits
  there, otherwise the popup moves to where it fits (owner request
  2026-11-30). Built 2026-12-01 (`relationship-popup.svelte`,
  `relationship-popup-placement.ts`): the ends are shown as they lie on the
  canvas, the table further left first, and stay put while the popup is
  open, so picking 1:N or N:1 (which may swap the stored ends) never flips
  them. Right-click on a line opens its context menu with Delete (RL-05)
- Column rows (CO-02, built 2026-12-01): the type field is a combobox over
  the core's catalog (`catalog.get`, loaded once per dialect into a
  `TypeCatalogState`); typed text is read against it (aliases become the
  catalog name, missing params take their defaults, brackets are
  `array_dims`). The `...` menu's Attributes, or the row's attributes
  toggle, opens the attributes row shared with the design preview (the
  default value, its kind inferred from the text without a badge, auto
  increment and unsigned, showing only what the type takes; CO-04.2); the
  comment has its own field under the row and an enum or set column its
  values row (CO-09.3), both shared with the preview. A type change clears
  what the new type does not take in the same `column.update` (CO-15). The key type follows the canonical rule
  (CO-02.3); choosing Primary key moves it from the column that had it.
  Every column action is one `apply` through `ColumnActions`
- Show comments (CO-12.3, built 2026-12-01): a per-user view choice in
  `LayoutState` (browser storage), sent to the core with `view.set` before
  the index loads and on every toggle, so the core's table heights include
  one 18 px line per comment. The canvas draws each comment on one line
  with an ellipsis at the full level only, takes node heights from the
  render data's `h`, and moves row handles down under the comment lines
- Reordering columns (CO-13): in the Tables list, each column row has a grip
  at its left edge, shown on hover and focus, and always on coarse pointers.
  Only the grip starts a drag, so the name and type fields keep working.
  While dragging, the row is lifted and follows the pointer, kept inside
  its own list, and the other rows move aside to open the slot where it
  will land, with no gap left behind (CO-13.3, owner 2026-12-01; the drag
  math is `tables-panel/row-reorder-drag.svelte.ts`, shared with the index
  section); Escape puts every row back. The drop is one `column.move`
  change, so it is one undo step. Alt+ArrowUp and Alt+ArrowDown in the row
  (or the arrow keys on the grip) and Move up and Move down in the row's
  `...` menu move it one place, and the new position is announced. Canvas
  rows are not reorder targets, because dragging there draws relationships
  (owner request 2026-11-30)
- Index section (IX-02, IX-03, built 2026-12-01): under a table's columns in
  the Tables list, every index except a column's own plain index (shown as
  its Index key type), hidden when there are none: type, columns (a
  checkbox menu, in order), name (empty means the generated name) and
  Delete, reordered by drag or Alt+arrows (`index.move`). Add index and
  Ctrl/Cmd+' (the selected table, else the one edited last, IX-04) open a
  draft row that takes two or more columns and a type before one
  `index.add`; a second primary key is refused by the core with a message
- Double-click a group header or note to rename it (CV-13); double-click a
  table to open it in the Tables list, scrolled to it (NV-02.3, the design
  preview's, owner 2026-12-02). Enter or blur commits, Escape cancels. A
  name edit is one `apply` when it commits, not one per keystroke
- Right-click opens the context menu for the target (SE-05)
- Selected table comes to the front (`elevateNodesOnSelect`, CV-18) and its
  relationships are highlighted (CV-09)
- Hold Space to pan (`panActivationKey`, its default `' '`, CV-17)
- The wheel is ours (`zoomOnScroll` and `panOnScroll` off, a capture
  listener on the canvas): pinch and Ctrl/Cmd + wheel zoom around the
  pointer, a mouse wheel notch zooms, a trackpad scroll pans (CV-01).
  Opening a diagram fits at once; zoom steps and fit glide, and a step
  pressed during a glide continues from its target
- A glide at one zoom is straight: Svelte Flow's own zooms out and back in,
  which restyles the whole canvas in each frame. In a diagram of more than
  100 tables, a table more than two screens away is gone to at once: the old
  drawing is taken away first, then the tables in view come a few a frame
  (`drawing-steps.ts`), as many as the last frame had room for and at most
  24, each step in a task of its own after the frame (CM-03.6). A
  smaller diagram glides at any distance, as the design preview does
- With more than 100 tables from the core (`mostTablesOfSmallView`) the
  tables are drawn in those steps, and a line does not put its tables that
  are out of view on the page. A smaller view is drawn at once, with them
- Until the groups slice, groups and notes are drawn behind and beside the
  tables as plain nodes (`group-region`, `sticky-note`), not as parents; the
  `table-group` parent node comes with GR-01

## State

State lives in small classes built on Svelte 5 runes, created per editor
and provided through Svelte context (no global singletons). Large
collections use `$state.raw` and are replaced, not deeply mutated, so Svelte
does not wrap thousands of objects in proxies.

| Class | Holds | Fed by |
| --- | --- | --- |
| `CoreSession` | the open document's id, read-only flag and open warnings, revision, dirty, history labels, issues, capabilities, object counts; starts the core and opens documents in it | `hello`, `new`, `open` and `stats` results, then core events (`changed`, `history`, `issues`, `dirty`) |
| `DiagramIndex` | light index: id, kind, name, rect, group for every object | `index.get`, then `changed.index` patches |
| `RenderCache` | render data for objects in the view rectangle (and stubs) at the current level of detail | `viewport.set` results and `changed.upserted` |
| `ViewportState` | x, y, zoom | canvas; saved per diagram in browser storage or the server user settings |
| `SelectionState` | selected ids, primary selection | canvas, lasso and panels |
| `LayoutState` | panel widths, open panels, tabs, view mode | UI; saved in browser storage |
| `AppSettings` | theme, memory panel on or off | settings screen; browser storage or server |

The line notation is not a user setting: it is the diagram's
`relationship_style` (`06-data-model.md`, RL-10), so exports and shared
views look the same for everyone.

The inspector and other side panels show objects that may be off screen, so
they do not rely on `changed.upserted` (visible objects only). `changed.ids`
lists every object a change touched; a panel refetches its object with
`object.get` when its id is in that list.

Storage is not part of `CoreSession`: the diagrams feature has a small
controller on top of it (`features/diagrams/diagram-storage-controller`)
that opens a document from browser storage or a file and runs Save
(`serialize`, then `BrowserStorage`) and Save to file (`serialize`, then
`FileStorage`).

Data flow:

```
user action -> command -> CoreClient request -> core (worker)
                                                   |
       Svelte re-renders <- state classes <- events (changed, history, issues, dirty)
```

The UI never edits the document itself and never updates state ahead of the
core, except the live position of a node during and right after a gesture
(see Interaction rules).

## Commands, menus and shortcuts

- A `CommandRegistry` holds every user action once: id, label, icon,
  shortcut, `when` (is it available now, for example "a table is
  selected") and `run`
- The menu bar, toolbar, context menus, command palette (NV-03, Phase 1)
  and keyboard shortcuts all read from the registry, so a new action appears
  everywhere at once
- A `ShortcutManager` binds registry shortcuts with scopes: canvas, panel
  input, code editor, dialog, and later proposal review (Phase 4, where Left
  and Right step through changes). Canvas shortcuts never fire while typing
  in an input or the code editor (NV-09, CO-19)
- Shortcuts follow the table in `02-feature-inventory.md` section 11, with
  Ctrl on Windows and Linux and Cmd on macOS
- Key matching works on every keyboard layout (NV-09.2, tested with
  recorded US, UK, German and French key events in `shortcuts.test.ts`):
  - Shortcuts with Alt/Option match on the letter or on `event.code`,
    because Option changes the typed character on macOS (Option+M types
    "µ") while Alt does not on Windows and Linux (French Alt + printed M)
  - Letters and character shortcuts (`/`, `\`, `'`, `;`, `=`, `-`) match on
    `event.key`, so they follow the character printed on the user's key,
    with `event.code` as the fallback only when the layout has no such key:
    a letter or digit shortcut when the layout types a non-Latin character
    there (French `à` on the 0 key), or a Shift shortcut for a digit or
    punctuation key when Shift types another character that is not a letter
    (US Shift+1 types "!"). A Latin letter or punctuation the layout typed
    never falls back, so German Ctrl+Y is redo and German Ctrl+- does nothing
  - `\` sits on two codes, `Backslash` and `IntlBackslash` (the ISO key left
    of Z, where UK prints `\`)
  - A match on the typed character wins over a match on the position across
    all commands: German Ctrl/Cmd+Shift+# types `'` and adds an index, and
    German toggles the left panel with Ctrl/Cmd+Shift+< (the key that
    prints `|`)
  - The design preview matches its keys by hand and keeps its own layout
    gaps until the owner approves moving it onto the same matcher (D4 of
    the keyboard-layouts plan)
- Ctrl/Cmd+F focuses the search box of the Tables panel, which searches
  tables and columns by a name holding the typed text and locates the
  chosen result (NV-07); the command palette (Ctrl/Cmd+K) also jumps to any
  table or column
- Help > Keyboard shortcuts and Ctrl/Cmd+/ list them from the registry
  (always in sync, NV-11)
- The command palette (Ctrl/Cmd+K, Phase 1 since 2026-12-02) searches
  commands and, through the core's `search`, tables and columns

## Dialogs and flows

| Dialog | Flow |
| --- | --- |
| Import (IM-01) | Phase 1: paste or upload (or a file dropped on the editor) -> `import.parse` preview with stats, warnings and name conflicts -> keep both or override -> `import.apply`. Phase 2 (IM-14): multi-step dialog with the GitHub source and an import log |
| Export (EX-01) | File > Export is a submenu: Export... (Mod+E) opens the dialog on the last format used, then every format (EX-11) grouped as SQL, Image, Code and Docs opens it with that format picked. The dialog runs scope first (all, selection, group) -> format -> options (SQL: comments, drop statements, a transaction where the dialect allows it; images: quality for WebP and JPG, scale, style, and a transparent background for PNG and SVG with the size checked against EX-07.3; AdonisJS version) -> download. The formats are a registry (`features/import-export/export-formats.ts`); the last one used is remembered |
| Diagram settings | Phase 1: name, line notation (RL-10), defaults; the dialect changes from the status bar badge (DB-14, Phase 1 since 2026-12-02). Phase 1b (DM-05): description, default table color, default column type and comments collapsed in both modes, and autosave in server mode |
| New diagram | name, dialect. Server mode (DM-07, the launchpad): start Empty, Import SQL (the editor opens with the Import dialog) or Open a file (`.dbts.json`), created on the server before the editor opens; an empty diagram shows the first-run card (CV-24). Templates in Phase 5 (TP-01) |
| Keyboard shortcuts, About | from the registry; version and channel, source link (SV-09) |

Notifications use toasts (Sonner): saved, undo hints, import results,
errors. The undo message is raised above the canvas controls
(`canvas-ui/undo-message.ts`), so it never covers their Undo and Redo
(owner, 2026-12-24).

### Image export

The canvas only holds what is on screen at the current level of detail, so
images are not taken from it (EX-07, EX-08):
- The export dialog asks the core for `render.get` with the export scope at
  the `full` level, so objects outside the view and below the zoom cut-offs
  are included
- Our own SVG renderer draws that data with the same geometry, colors and
  notation as the canvas nodes; SVG export is that output
- PNG, JPG and WebP are rasterized from the SVG in an `OffscreenCanvas`
- Size limits (EX-07.3) are checked from the scope's bounds before
  rendering
- A Playwright visual test compares the renderer with the canvas, so the
  two do not drift

### Clipboard

- Copy writes DBML as plain text, plus our JSON as a web custom format
  (`web application/x-dbtablesketch+json`) where the browser supports it
  (Chromium-based browsers; verify Firefox and Safari)
- Where custom formats are missing, the app also keeps the last copied JSON
  in browser storage, keyed by a hash of its DBML text; pasting text with
  that hash restores the exact copy, across tabs
- Any other pasted text goes to the import flow (DBML import from Phase 2)

## Saving and recovery

- Static mode: Save writes to browser storage (PG-08); Save to file writes
  the `.dbts.json` file (PG-09)
- Linked files (PG-09.5 to PG-09.8, Chrome and Edge): a diagram opened from
  or saved to a file stays linked to it, and Save writes that file too.
  After a reload, the first Save asks the browser's write permission (it
  needs a user gesture, so it never happens on open). The diagram list and
  the File menu show the linked file's name; File > Unlink file ends the
  link. These are added to the design preview first, with the owner's
  approval. The first Save also asks the browser to keep the app's storage
  (`navigator.storage.persist()`, PG-08.8)
- Save as (PG-11), the clickable save status, the first-visit question and
  autosave for browser and linked files (PG-17) are planned in D20; Save
  asks for a linked file's write permission on the click, before
  serializing (PG-09.9)
- A recovery draft of 1 MB or more is stored by a worker
  (`storage/draft-worker.ts`), since storing it holds its thread up for
  about 35 ms with 2,000 tables (CM-03.6); a hidden page stores it itself
- A recovery draft is written to browser storage shortly after every change
  (debounced), separate from the saved version, so a crash or a closed tab
  never loses work; reopening offers to restore it
- Static mode, the same diagram in two tabs: the first tab holds a Web Lock
  for the diagram id (`navigator.locks`); a second tab opens it read-only
  with a banner and an "Edit here" button that takes the lock over
  (BroadcastChannel tells the first tab to go read-only)
- Server mode: autosave through `ServerStorage` (DM-03, Phase 1b)
- Leaving with unsaved changes asks for confirmation
- How it is built (PG-08.3, PG-08.4, PG-08.6): `DiagramStorageController`
  (`features/diagrams/`) writes drafts through a `DraftWriter` about 1 s
  after the last change with `serialize` and `mark_saved: false`, flushes
  on `pagehide` and when the page is hidden, and offers a draft newer than
  the saved diagram on open; Save removes it. `DiagramTabLock` takes the
  Web Lock `dbtablesketch-diagram-<id>` with `ifAvailable` ("Edit here"
  uses `steal`) and listens on the `dbtablesketch-tab-locks`
  BroadcastChannel. The leave question is SvelteKit's `beforeNavigate`:
  the browser's own question on unload, our dialog in the app
- `CoreSession` keeps the diagram's name and dialect from
  `diagram.summary`, refreshed after every apply, undo and redo, so the
  title follows renames and their undo. For a real document, Edit > Undo
  and Redo and their shortcuts go to the core; the sample diagram keeps the
  design preview's history
- Make a copy (DM-04.1) copies every table, group and note with
  `clipboard.copy`, pastes them into a second core session (`new`, then
  `objects.paste` at the same top left, which gives new ids), copies the
  description and settings, saves the copy and opens it. New diagram
  (DB-01.1) is `new` in a core session, saved at once

## Theming

- All colors come from the shadcn-svelte theme tokens in `packages/ui`;
  light and dark themes, following the system by default (TH-01)
- The 12 table colors, 8 note colors and group colors are token palettes
  tuned to read well in both themes
- Image export renders with the chosen theme or the clean print style
  (EX-07)

Theme (TH-01.3, 2026-12-01): Svelte Flow's own colors use `light-dark()`
with the color scheme it is given, which follows the system unless told
otherwise, so the canvas passes the app's resolved theme as
`forceColorMode` and its background layer takes our `--canvas` and
`--grid-dot` tokens. The canvas follows the app's theme toggle, also when
it differs from the system.

## Accessibility (TH-04)

- Every control reachable by keyboard; visible focus rings
- Regions: F6 and Shift+F6 cycle focus between the top bar, left panel,
  canvas, right panel and status bar
- Canvas keyboard support (our own, with Svelte Flow's turned off):
  - Tab and Shift+Tab move between tables in reading order from the light
    index (top to bottom, then left to right), including tables outside
    the view; the view pans to the focused table
  - Arrow keys move the selected table one grid step (Shift for larger
    steps) through `layout.move` with a `merge_key`, so a run of nudges is
    one undo step
  - Enter opens the table in the inspector; Delete removes the selection
  - Escape returns focus to the canvas region, and the next Tab leaves the
    canvas, so focus is never trapped; the canvas help text says so
- ARIA labels on canvas nodes ("Table users, 6 columns, 2 relationships";
  the counts are in the render data at every level) and live announcements
  for actions ("Column email added")
- Respects reduced motion and passes axe checks in CI

## Performance rules

- No message to the core per frame: drags and resizes commit once,
  `viewport.set` is throttled to every 100 ms while panning or zooming,
  and skipped while the last answer still covers the view
- Svelte Flow gets nodes and lines in a stable order (those shown keep
  their order, new ones last) and no new arrays when an answer changed
  nothing; render data is compared with each cached object's JSON made
  once (PF-01.4, 2026-12-02)
- A change of selection costs in proportion to what it changed, not to
  the diagram (PF-01.5, 2026-12-02): the canvas builds again only the
  nodes of the tables whose selection changed and the lines touching them
  (`updateSelection` in `flow-elements.ts`, from what the last full build
  worked out) and swaps them in where they are shown; "selected", "the
  only one selected" and "touched by the lasso" are a flag per table
  (`IdFlags`, `state/id-flags.svelte.ts`, on `createSubscriber`, since
  Svelte does not track a `$state` made inside the reaction that reads
  it), so the Tables list and the drawn tables run again only for the
  tables that changed; a line routes again only when its end points
  move, not on every node change (no `useInternalNode`); whether tables
  can be dragged is Svelte Flow's `nodesDraggable`, so switching to the
  pan tool builds no node; and the left panel switches to the Inspector
  in a task of its own after the selection (hiding the 2,000-item Tables
  list takes the browser time in proportion to the list), with the
  several-tables view built only while its tab is shown
- Two patches to Svelte Flow (`patches/`, applied by Bun's
  `patchedDependencies`, PF-01.4, 2026-12-02): `@xyflow/svelte` keeps its
  visible nodes in the store's order (it appended the off-screen ends of
  visible lines, so a node panning into view changed place and the keyed
  list moved hundreds of mounted nodes in one frame), and `@xyflow/system`
  lets a node measured with no handle elements keep the handles it was
  given. So only `table` nodes (the full level, where lines are drawn from)
  have handle components; keys, compact and collapsed nodes have none and
  mount faster, and every node is given its height in the page (the 1px
  border included), so Svelte Flow does not measure it again on mount.
  Drop a patch when Svelte Flow fixes the same thing upstream
- Large lists are virtualized (tables list, search results, issue list)
- Large collections in `$state.raw`
- The core batches `changed` events per frame of work
- Heavy work (import, auto layout, export) runs in the worker with
  progress and cancel
- Code that loads on demand (dialogs, the export renderer) is prefetched
  when the browser is idle after start, so static mode keeps working with
  the network gone once the app has loaded (PG-10.2)
- Performance budgets checked in CI (PF-03, PF-01.4), all in
  `performance-budgets.json` (PF-03.2). The checks
  (`apps/web/tests/performance/canvas-speed.spec.ts`, and
  `auto-layout-speed.spec.ts` for PF-03.1's auto layout of 200 tables
  under 500 ms, timed from the `layout.auto` request to the core's answer;
  `bun run test:performance`, Playwright tracing off) run in the `performance` CI
  job on every pull request that changes the canvas (the `canvas` area in
  `scripts/ci/changes.ts`). Svelte Flow's `onlyRenderVisibleElements`
  already leaves out every line whose two ends' box is off screen
  (`isEdgeVisible`, per frame), and below 25% lines have no hit path
  (2026-12-02). `CANVAS_CPU_SLOWDOWN=4` slows the page's CPU locally to
  stand in for a CI runner (a GitHub runner measured about twice as slow
  as an Apple M3 on this check). From SPIKE-01:
  scripted pans at 100%, 35% and 15% with 500 and 2,000 tables in
  headless Chromium, no main-thread task over 50 ms (one retry allowed),
  a dropped-frame share of at most 10% at 500 tables and 20% at 2,000
  (the spike's path: 0% to 4%; verify on a GitHub runner). A zoom sweep
  across levels stays out of PF-01.4 until the drawing below about 12%
  zoom changes (D11 open point); today it has 79 to 153 ms tasks
  headless. Compare dropped-frame share and long tasks, not single worst
  frames: the headless shell shows long frame gaps with no long task
- Canvas adapter rules, proven by SPIKE-01 (`spike/svelte-flow-scale`):
  - every node gets `width`, `height` and `handles` from our own
    geometry (header 34 px, row 26 px). Without them Svelte Flow mounts
    every new node once to measure it before it can cull it: 58 fps falls
    to 17 at 2,000 tables zoomed out, and to 8 with a 665 ms task at 5,000.
    Each node also gets `measured` with the same size: Svelte Flow never
    measures these nodes, and its `NodeResizer` starts from `measured`
    (found 2026-11-30)
  - `onlyRenderVisibleElements` stays on; culling only by our margin
    rectangle is worse (32 fps with 258 ms tasks on the 5,000-table zoom
    sweep)
  - node and edge objects are reused while their render data is unchanged
    (Svelte Flow keeps a node's measured internals for the same object);
    building the arrays takes at most 14 ms at 5,000 tables
  - stubs have no `parentId` (their group is not in the render data);
    groups come first in the node array with members at relative positions
  - an edge end goes to the table handle when its column is not drawn;
    `ConnectionMode.Loose` with every handle of type `source`
  - our lasso hit-tests the light index (0.2 ms at 5,000 tables) and
    highlights through a flag per table in context; Shift-drag on empty
    canvas is kept from Svelte Flow's pan with a capture listener
  - edges draw under nodes, so a group's light tint lies over the lines
    inside it (accepted; check in review)

## Strings and localization

All user-facing text lives in one messages module (`lib/i18n/en.ts`) from
the start, so localization (TH-02) later means adding languages, not
rewriting components.

## Errors

- A failed request shows a toast with a plain message and leaves the
  diagram unchanged
- If the worker crashes, the app restarts it and reloads the diagram from
  the recovery draft, then tells the user that the work is restored and the
  undo history was lost
- An error boundary (`<svelte:boundary>`) around the canvas keeps the rest
  of the app usable

## Folder structure (`apps/web/src/`)

```
routes/
├── +layout.svelte              app shell, theme, context providers, ?route= restore
├── +page.svelte                diagram list or dashboard
├── d/[id]/+page.svelte         editor
├── d/[id]/docs/                docs view: overview, table pages (Phase 2)
├── d/[id]/versions/[versionId]/  read-only preview of a tagged version (Phase 2)
├── s/[shareId]/, embed/[shareId]/  shared view and embed of a public diagram (Phase 2)
├── draw/, snapshot/[snapshotId]/   server playground and snapshot view (Phase 2)
├── login/, setup/              server mode
├── tools/                      tools list, SQL and DBML to diagram, SQL formatter (Phase 2)
└── settings/
lib/
├── core/                       CoreClient, worker bootstrap, WASM loader
│   └── ts-core/                temporary TypeScript core
├── storage/                    StorageAdapter + browser, file, server; tab lock
├── state/                      CoreSession, DiagramIndex, RenderCache, ViewportState,
│                               SelectionState, LayoutState, AppSettings
├── commands/                   CommandRegistry, ShortcutManager, command definitions
├── i18n/                       messages
├── features/
│   ├── shell/                  top bar, menu bar, status bar, left and right panels
│   ├── canvas/                 Canvas.svelte, nodes/, edges/, lasso/, minimap/, context-menu/
│   ├── tables-panel/           virtualized table list, search, locate
│   ├── inspector/              table editor, column rows, attributes, indexes, checks, bulk
│   ├── issues/                 issues panel
│   ├── import-export/          import and export dialogs, SVG renderer, clipboard
│   ├── diagrams/               list, dashboard, settings dialog, new diagram
│   ├── docs/                   docs view, its search and the data dictionary PDF writer (Phase 2)
│   ├── sharing/                Share menu, Manage access, Embed, Copy as Markdown, shared view (Phase 2)
│   ├── playground/             snapshot links, links that open a diagram, Save to account (Phase 2)
│   ├── history/                History panel, Tag a version, Restore, compare mode (Phase 2)
│   ├── code-mode/              CodeMirror editor (Phase 2)
│   ├── command-palette/        (Phase 2)
│   └── memory-panel/
└── components/                 app-wide components on top of packages/ui
tests/
├── unit/                       Vitest: state classes, commands, components
└── e2e/                        Playwright against the static build
```

## Testing

- State classes and commands: Vitest with the TypeScript core in a test
  worker
- Components: Vitest component tests for the inspector, dialogs and nodes
- End to end: Playwright against the static build (create, edit, undo,
  import, export, save, reload, a deep link reloaded under the Pages base
  path), the same tests later against server mode
- Visual: the SVG export renderer compared with the canvas
- Shortcuts: tested on the US, UK, German and French layouts
- Tests name acceptance criterion IDs (`test("TB-11.1 ...")`)

## Settled questions (2026-11-29)

- Level of detail: three levels (full, keys only, name only) at 50% and
  25% zoom, confirmed by SPIKE-01 (2026-11-30); the UI owns the cut-offs
  and sends `detail`. Below about 12% on big diagrams a fourth way of
  drawing is proposed (D11 open point)
- Long lists: `virtua`
- Dark mode: `mode-watcher`, as in the shadcn-svelte docs
- From the review:
  - Lines to off-screen tables: the core sends the far table as a stub
  - Anchors: table handles as the fallback when a column is not drawn
  - The light index carries names (tables panel, search, keyboard order)
  - `changed.ids` lists every touched object, so panels stay current
  - Images come from `render.get` and our own SVG renderer, not the canvas
  - Svelte Flow's delete key, keyboard moves, selection box and minimap are
    off; ours replace them
  - Deep links on Pages: the website's root `404.html` redirects app paths
  - Line notation is a diagram setting, not a user setting
  - Names commit on Enter or blur; `merge_key` is for nudges
  - Same diagram in two tabs: Web Lock, second tab read-only
