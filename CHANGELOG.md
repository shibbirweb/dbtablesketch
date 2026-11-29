# Changelog

All notable changes to DBTableSketch are documented in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

Every user-visible change adds a line under `[Unreleased]` in the same pull request. Release notes come only from this file; versions and dated sections are written by the release workflows, never by hand.

## [Unreleased]

### Added

- The DBTableSketch website on GitHub Pages: a landing page drawn like a database diagram, the docs (introduction and getting started) with search, and the changelog. The app opens at `/app/`, and a link to any page in the app also works when the page is reloaded.
- A design preview of the app with an editable sample diagram, in the same blueprint look as the website: the list of your diagrams, and the editor. Click a table in the Tables list to edit its columns in place (name, a type picker that groups and filters the PostgreSQL types, nullable, key, Enter to move on), drag from a column's dot to another column to draw a relationship and drag its line any way to bend it (it reroutes around other tables), click a line to set its kind (1:1, 1:N, N:1), optional ends, on delete and on update (also shown on a chip under each linked column in the Tables list), drag tables, notes and groups to move them, and undo or redo any change. Pinch or Ctrl/Cmd + scroll to zoom smoothly around the pointer. Add a comment to a column from its `...` menu or write one for every column with the table's comments button, and show table and column comments on the canvas with the comments button. Groups, sticky notes you can resize, color (8 colors) and set the text size of, a minimap, an Issues panel with one-click fixes, File, Edit, View and Help menus with shortcuts, and View > Theme (System, Light or Dark).
- File > Export in the app preview lists every planned export format, grouped as SQL (MySQL, MariaDB, PostgreSQL, SQL Server, SQLite), Image (WebP, PNG, JPG, SVG), Code (DBML, JSON, Laravel migrations, Laravel Blueprint, AdonisJS migrations) and Docs (Markdown for AI, data dictionary PDF). Each opens an export dialog: pick the whole diagram, the selected table or a group, then the format and its options. Ctrl/Cmd + E opens it on the last format used. JSON downloads now; the other formats arrive with the editor.
- Reorder columns in the app preview's Tables list: drag a column by the grip at its left edge, or press Alt + up or down arrow (also Move up and Move down in its `...` menu). Escape cancels a drag, undo puts the old order back, and the table on the canvas follows.
- The list of your diagrams in the app now shows the diagrams saved in this browser, the most recently saved first, with each one's database, table count and when it was saved. Rename a diagram or delete it (after a confirmation) from its `...` menu. If the browser does not allow the page to store anything, the list says so. The sample diagram is still there to try the editor.
- The docs sidebar now ends with a link to the changelog, and the header links it already shows (Docs, Changelog) no longer appear twice in it.
- Docs for AI agents: `/llms.txt` says what DBTableSketch is and links every docs page with its description, and `/llms-full.txt` holds the full text of the docs.
- A guide to publishing your own copy of the app and docs on GitHub Pages from a fork, and an Install with AI prompt on the getting started page that walks an AI coding agent through it with only the guide's commands.
