# Part 8: Parity, focus fix and ready

## Goal

Three things, then the pull request is ready: (1) the owner's answer to part 7b's question: after Enter on a column in the command palette the cursor stays in the column's name field, on both pages (D5); (2) pixel comparisons of the presentation bar and the open command palette between the preview and the real editor, light and dark; (3) every check green, the pull request description written, `gh pr ready 445`. No speed scenario is added (D6).

## Read first

- `README.md`, and Handoff from part 7b.
- `apps/web/tests/e2e/design-parity-column-templates.spec.ts` (69 lines, the pattern to copy).
- Only the line ranges named in Code below for the other files.

## Known facts

- Checked 2026-12-06 at `e532c4b`.
- Shared palette `canvas-ui/command-palette.svelte`: `runEntry(entry)` calls `onOpenChange(false)` then `entry.run()`; `<Dialog.Content class="top-[18%] translate-y-0 gap-0 p-0 sm:max-w-lg" showCloseButton={false}>` at `:129`. When the dialog closes it gives focus back to where it was (Bits UI's close auto focus), which takes the focus away from a column name focused by `entry.run()`; that is why the preview ends with nothing focused (part 7b's Handoff).
- The preview focuses a column through `editor.columnToFocus` (`design-preview/tables-panel/column-row-editor.svelte:161` to `:165`); the real editor through `columnActions.columnNameToFocus` (`shell/diagram-editor.svelte`, `editColumn`).
- `command-palette.spec.ts` test `NV-03.1 a column search lists table.column with its type, and Enter goes to the column` checks only what both pages did (D4); after this part both focus the name.
- Parity helpers (`tests/e2e/design-parity-pages.ts`): `openBoth(browser, "online-shop", theme, comparisonLevels[0]!)` returns `{ preview, real, close }` (each a `CanvasSide` with `page`), `compareElements(testInfo, preview, real, label, previewSelector, realSelector)`, `expectNoDifferences(comparisons)`, `themes`, `parityPageOptions`. Files named `design-parity-*.spec.ts` run in CI's `parity` shards.
- D6: the presentation layer draws only the strokes, the laser loop requests no frame while its trail is empty (part 5), and presenting turns pointer events off for the diagram, so panning while presenting does no more work per frame than PF-01.4 measures.

## Code

### 1. `apps/web/src/lib/features/canvas-ui/command-palette.svelte` (D5)

Run the chosen entry after the dialog has closed and keep the focus it sets:

```ts
/** The entry chosen with Enter or a click; it runs once the dialog has closed (D5). */
let pendingEntry: PaletteEntry | null = null;

function runEntry(entry: PaletteEntry | undefined) {
  if (!entry) {
    return;
  }
  pendingEntry = entry;
  onOpenChange(false);
}

/**
 * When the palette closes after an entry was chosen, the entry runs now and the dialog does not
 * give the focus back, so going to a column leaves the cursor in its name (owner, D5).
 */
function handleCloseAutoFocus(event: Event) {
  const entry = pendingEntry;
  pendingEntry = null;
  if (entry) {
    event.preventDefault();
    entry.run();
  }
}
```

and on `<Dialog.Content ...>` add `onCloseAutoFocus={handleCloseAutoFocus}`. If Bits UI calls `onCloseAutoFocus` before the content is gone and the focus trap pulls the focus back, run the entry in `requestAnimationFrame(() => entry.run())` inside the same branch instead.

### 2. `apps/web/tests/e2e/command-palette.spec.ts`

In the column test, after Enter: `await expect(page.locator(":focus")).toHaveValue("id")` on both sides (replace the D4 "what both do" check). Add one assertion to test 2 (`Up, Down and Enter run the chosen action`): it still runs (unchanged expectations prove actions still work after the delay).

### 3. `apps/web/tests/e2e/design-parity-presentation.spec.ts` (new)

Copy the structure of `design-parity-column-templates.spec.ts` (imports, `test.use(parityPageOptions)`, `test.describe.configure({ mode: "parallel" })`, a loop over `themes`, `test.setTimeout(120_000)`, `openBoth`, `close()` at the end). Selectors:

```ts
const presentationBar = '[role="toolbar"][aria-label="Presentation tools"]';
const commandPalette = '[role="dialog"]';
```

Test 1, title `CV-20.1 the presentation bar matches the design preview in the ${theme} theme`:

```ts
for (const side of [preview, real]) {
  await side.page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(side.page.locator(presentationBar)).toBeVisible();
  await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
  await side.page.waitForTimeout(300);
}
const comparisons = [
  await compareElements(testInfo, preview, real, "bar, laser pointer", presentationBar, presentationBar),
];
for (const side of [preview, real]) {
  const bar = side.page.locator(presentationBar);
  await bar.getByRole("radio", { name: "Pen", exact: true }).click();
  await bar.getByRole("radio", { name: "Blue", exact: true }).click();
  await bar.getByRole("radio", { name: "Thick", exact: true }).click();
  await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
  await side.page.waitForTimeout(300);
}
comparisons.push(
  await compareElements(testInfo, preview, real, "bar, blue thick pen", presentationBar, presentationBar),
);
expectNoDifferences(comparisons);
```

Test 2, title `NV-03.1 the command palette matches the design preview in the ${theme} theme`:

```ts
const modifier = process.platform === "darwin" ? "Meta" : "Control";
for (const side of [preview, real]) {
  await side.page.keyboard.press(`${modifier}+k`);
  await expect(side.page.locator(commandPalette)).toBeVisible();
  await side.page.waitForTimeout(300);
}
const comparisons = [
  await compareElements(testInfo, preview, real, "palette, empty search", commandPalette, commandPalette),
];
for (const side of [preview, real]) {
  await side.page.keyboard.type("orders.");
  await expect(side.page.locator(commandPalette).getByRole("option").first()).toBeVisible();
  await side.page.waitForTimeout(300);
}
comparisons.push(
  await compareElements(testInfo, preview, real, "palette, column search", commandPalette, commandPalette),
);
expectNoDifferences(comparisons);
```

If a comparison differs, open the attached images (the helper attaches both and the difference; download the CI artifact into `~/prefetch/dbtablesketch/presentation-and-palette/`), and fix the real side to match the preview, never the preview. If the only difference is the caret blinking in the search field, blur it the way `design-parity-column-templates.spec.ts:36` does before comparing, on both sides.

### 4. The pull request (after every check is green)

`gh pr edit 445 --body-file <file in ~/prefetch/dbtablesketch/presentation-and-palette/>` with:

- A short summary: presentation mode (CV-20) and the command palette (NV-03) on the real editor, from the preview's own components; the core's `qualified` search; the palette keeps a chosen column's cursor (owner).
- Criteria now fully tested, each with its spec: CV-20.1 `presentation-start-stop.spec.ts` and `design-parity-presentation.spec.ts`; CV-20.2 `presentation-read-only.spec.ts`; CV-20.3 and CV-20.6 `presentation-drawing.spec.ts`; CV-20.4 and CV-20.5 `presentation-laser-text.spec.ts`; CV-20.7 and CV-20.8 `presentation-bar.spec.ts`; CV-20.9 `presentation-start-stop.spec.ts`; NV-03.1 `command-palette.spec.ts` and `design-parity-presentation.spec.ts`.
- Test plan, plain bullets: unit tests (presentation drawing, palette entries, core search), the conformance check for `qualified`, the e2e specs above on both pages, the pixel comparisons light and dark.

Then `gh pr ready 445`.

## Steps

1. `git pull`; Code section 1; `bun run check`; `bunx --bun vitest run src/lib/features/canvas-ui` in `apps/web`.
2. Code sections 2 and 3.
3. Commit `fix:[#96] the palette keeps a chosen column's cursor; presentation bar and palette pixel comparisons`, push, wait for every check (`gh pr checks 445 --watch`), fix what this part broke in this session.
4. Code section 4.

## Done when

- After Enter on a column, the cursor is in its name field on both pages, tested.
- `design-parity-presentation.spec.ts` passes light and dark in CI, every check on the head commit is green, and #445 is ready for review with the description above.

## Review before ending

- `gh pr checks 445` shows no failing or pending check; `gh pr view 445 --json isDraft` is false.
- Add D5 and D6 to README Decisions if they are not there, tick this part in README Status (with the date), rewrite README Handoff (criteria to tick: CV-20.1 to CV-20.9, NV-03.1; anything left open), and end with the pull request number.
