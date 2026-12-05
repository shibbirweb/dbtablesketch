# Part 7b: Palette columns

## Goal

While searching, the real command palette lists columns as the preview does: `table.column` labels whose text contains the search, with the column's type, in diagram order, up to 10; Enter goes to the column (its table located on the canvas and the column's name focused in the Tables list) (NV-03.1, columns). The core's `search` request gets a `qualified` match rule and returns each column's type.

## Read first

- `README.md`, and Handoff from part 7.
- Only the line ranges named in Code below.

## Known facts

- Checked 2026-12-06 at `7d4ec05`. Part 7 built the palette: `findPaletteColumns` (a `PaletteColumnFinder` returning `[]`) sits right after `paletteTables` in `shell/diagram-editor.svelte`, and `onGoToColumn` already calls `locateTable` then `canvas.callbacks.editColumn`.
- Protocol `packages/core-protocol/src/requests.ts:129` to `:134`: `search: { payload: { query; limit; match?: "fuzzy" | "contains" }; result: { matches: { kind: "table" | "column"; id; table_id; name; score }[] } }`.
- TS core `apps/web/src/lib/core/ts-core/search.ts`: `type SearchMatchRule = "fuzzy" | "contains"` (`:8`), `searchDocument(document, query, limit, matchRule)` (`:39` to `:100`): `add(kind, id, tableId, name, score)` at `:60`, the per-table loop from `:65`, the sort at the end, `matches.slice(0, limit)`.
- `CoreSession.search(query, limit, match)` at `state/core-session.svelte.ts:239` to `:246` (`match: "fuzzy" | "contains"`).
- The conformance check for `search` is at `packages/core-protocol/conformance/checks/viewing-checks.ts:493` (both cores must pass these checks).
- The preview filters columns by `${tableName}.${columnName}`.toLowerCase().includes(search) in diagram order (`design-preview/command-palette.svelte`, the wrapper part 7 wrote, `findColumns`).

## Code

### 1. Protocol, `packages/core-protocol/src/requests.ts`

```ts
search: {
  /**
   * `qualified` (the command palette, NV-03): tables whose name contains the query and columns
   * whose `table.column` contains it, in diagram order, not ranked.
   */
  payload: { query: string; limit: number; match?: "fuzzy" | "contains" | "qualified" };
  result: {
    matches: {
      kind: "table" | "column";
      id: Id;
      table_id: Id;
      name: string;
      score: number;
      /** A column's type as written (`varchar(255)`); absent for tables. */
      column_type?: string;
    }[];
  };
};
```

### 2. TS core, `apps/web/src/lib/core/ts-core/search.ts`

- `type SearchMatchRule = "fuzzy" | "contains" | "qualified";`
- `add` takes an optional `columnType?: string` and sets `column_type` only when given; pass `column.type` at every column `add` call.
- At the top of `searchDocument`, after the empty-query return:

```ts
if (matchRule === "qualified") {
  const qualified: SearchMatch[] = [];
  for (const table of document.schema.tables) {
    const tableName = table.name.toLowerCase();
    if (tableName.includes(normalized)) {
      qualified.push({ kind: "table", id: table.id, table_id: table.id, name: table.name, score: 1 });
    }
    for (const column of table.columns) {
      if (`${tableName}.${column.name.toLowerCase()}`.includes(normalized)) {
        qualified.push({
          kind: "column",
          id: column.id,
          table_id: table.id,
          name: column.name,
          score: 1,
          column_type: column.type,
        });
      }
    }
  }
  return qualified.slice(0, limit);
}
```

(Use the real field that holds a column's type in the model; `grep -n "type" packages/core-protocol/src/model.ts` near the column type.)

### 3. Conformance, `viewing-checks.ts`

Add a check after the one at `:493`:

```ts
{
  name: "search with the qualified rule matches table.column text in diagram order, with column types",
  requires: [...opening, "search"],
  covers: { requests: ["search"] },
  async run(session) {
    await open(session);
    const { matches } = await session.call("search", { query: "users.em", limit: 10, match: "qualified" });
    expect(matches.length === 1 && matches[0]?.id === "c-users-email", `got ${JSON.stringify(matches)}`);
    expect(typeof matches[0]?.column_type === "string", "the column type is missing");
    const all = await session.call("search", { query: "id", limit: 50, match: "qualified" });
    // diagram order: every match's table comes no earlier than the previous match's table
    // (compare with the fixture's table order, as the other checks read it)
    ...
  },
},
```

Write the order assertion against the conformance document's table order (`conformance/documents.ts`), the way neighbouring checks read the fixture.

### 4. `CoreSession.search` (`state/core-session.svelte.ts:239`)

Widen `match` to `"fuzzy" | "contains" | "qualified"`.

### 5. `shell/diagram-editor.svelte`

Replace part 7's empty finder:

```ts
/** Columns for a palette search, from the core: `table.column` contains the search (NV-03.1). */
const findPaletteColumns: PaletteColumnFinder = async (search) => {
  const matches = await session.search(search, 10, "qualified").catch(() => []);
  return matches
    .filter((match) => match.kind === "column")
    .map((match) => ({
      id: match.id,
      tableId: match.table_id,
      tableName: index.entries.get(match.table_id)?.name ?? "",
      name: match.name,
      type: match.column_type ?? "",
    }));
};
```

(The core returns tables too; asking for 10 can leave fewer than 10 columns. Ask for 20 and slice the columns to 10 if a test shows fewer columns than the preview.)

### 6. Tests

- Vitest next to the TS core's search tests (`grep -rln "searchDocument" apps/web/src/lib/core`; add to that file, or `search.test.ts` if none): `qualified` returns `users.email` for `users.em`, keeps diagram order, includes `column_type`, keeps the limit, returns nothing for a blank query.
- Run the conformance checks the way the repository runs them for the TS core (`grep -rn "conformance" apps/web/package.json packages/core-protocol/package.json` for the script).
- E2e: add to `apps/web/tests/e2e/command-palette.spec.ts` (part 7's file), one test per side, title exact: `NV-03.1 a column search lists table.column with its type, and Enter goes to the column` : open the palette; type `orders.`; the Columns group appears; an option reads `orders.id` with a type detail; the list of column option texts is the same on both sides for the same search (read them and compare with a fixed list taken from the preview fixture: `readFixture("online-shop")` from `./design-parity-pages`, columns of `orders` in order, first 10); choose `orders.id` (click it); palette closed; the Tables list shows the `orders` table open with the `id` column's name field focused (`expect(page.locator(":focus")).toHaveValue("id")`).

## Steps

1. `git pull`; Code sections 1 to 5; `bun run check`; the vitest and conformance runs from section 6.
2. Add the e2e test (section 6).
3. Commit `feat:[#96] the palette searches table.column with column types, on the real editor`, push, wait for CI (`gh pr checks 445 --watch`), fix what this part broke in this session.

## Done when

- The real palette's column results match the preview's for the same search, and Enter on a column goes to it.
- The new vitest, the conformance checks and the e2e test pass (CI for e2e), with every other check green.

## Review before ending

- `grep -n "qualified" packages/core-protocol/src/requests.ts apps/web/src/lib/core/ts-core/search.ts apps/web/src/lib/state/core-session.svelte.ts` shows all three.
- Tick this part in README Status (with the date) and rewrite README Handoff: the full NV-03.1 coverage for part 8.
