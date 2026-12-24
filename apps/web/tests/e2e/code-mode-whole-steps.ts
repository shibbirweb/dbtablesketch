// Code mode from end to end: a schema written from nothing, changed on the canvas, broken and
// mended, undone, saved and opened again, with every byte of the text compared. The static build, a
// server's playground and a server's own diagrams run the same steps.
import { expect, type Page } from "@playwright/test";

import { emptyCanvasPoint, tableCount, waitUntilStill } from "./canvas-behavior-pages";
import { tableNode } from "./canvas-diagrams";
import {
  codeErrorCount,
  codeText,
  pasteCode,
  putCursorBehind,
  schemaPauseNotice,
  showView,
  viewButton,
  wholeCode,
} from "./code-mode-pages";
import { createEmptyDiagram } from "./diagram-files";

/** Uneven on purpose: comments, blank lines, tabs and letters outside ASCII have to stay. */
const librarySchema = `// The library 📚, é & 100%

Enum loan_state { // where a copy is
  out
  "handed back" [note: 'on the shelf']
}


Table authors   {
    id int [pk]   // a number
    name   varchar(120) [not null, note: 'As printed']
}

/* What can be
   borrowed */
Table books {
\tid int [pk]
\tauthor_id int
\ttitle text
\tstate loan_state

\tindexes {
\t\ttitle [name: 'by_title']
\t}
}

Ref written_by: books.author_id > authors.id [delete: cascade]   // the link

Note opening_hours { 'Mon to Fri' }
// the end
`;

async function leaveCode(page: Page): Promise<void> {
  const { x, y } = await emptyCanvasPoint(page);
  await page.mouse.click(x, y);
  await expect(codeText(page)).not.toBeFocused();
}

export async function writeDiagramInCode(
  page: Page,
  place: {
    listAddress: string;
    save: () => Promise<void>;
    /** The text of the saved diagram, as its storage has it. */
    readSavedCode: (diagramId: string) => Promise<string | null | undefined>;
  },
): Promise<void> {
  const diagramId = await createEmptyDiagram(page, {
    listAddress: place.listAddress,
    diagramName: "Library",
  });
  await viewButton(page, "Split").click();
  await expect(codeText(page)).toBeVisible();
  // Only the comment that shows the syntax (CM-14.1).
  expect(await wholeCode(page)).toMatch(/^(\/\/.*\n)+\n$/);

  // Written from nothing, in the place of that comment.
  await putCursorBehind(page, null);
  await page.keyboard.press("ControlOrMeta+a");
  await pasteCode(page, librarySchema);
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
  await expect(tableCount(page)).toContainText("1 relationship");
  await expect(codeErrorCount(page)).toHaveCount(0);
  expect(await wholeCode(page)).toBe(librarySchema);
  await leaveCode(page);
  await page.keyboard.press("Shift+Digit1");

  // Changed on the canvas: only its own lines follow. A click while the view glides selects nothing.
  await waitUntilStill(tableNode(page, "books"));
  await tableNode(page, "books").locator(".table-header").click();
  const columnName = page
    .getByRole("tabpanel", { name: "Tables" })
    .getByRole("textbox", { name: "Name of column title" });
  await columnName.fill("heading");
  await columnName.press("Tab");
  const withHeading = librarySchema
    .replace("\ttitle text", "\theading text")
    .replace("\t\ttitle [name", "\t\theading [name");
  await expect.poll(() => wholeCode(page)).toBe(withHeading);
  await tableNode(page, "authors").locator(".table-header").click();
  await page.getByRole("tab", { name: "Inspector" }).click();
  const tableName = page
    .getByRole("tabpanel", { name: "Inspector" })
    .getByRole("textbox", { name: "Name" });
  await expect(tableName).toHaveValue("authors");
  await tableName.fill("writers");
  await tableName.press("Tab");
  const withWriters = withHeading
    .replace("Table authors ", "Table writers ")
    .replace("> authors.id", "> writers.id");
  await expect.poll(() => wholeCode(page)).toBe(withWriters);

  // Broken, the diagram stays as it was; mended, everything typed meanwhile is there.
  await putCursorBehind(
    page,
    "\tstate loan_state\n\n\tindexes {\n\t\theading [name: 'by_title']\n\t}",
  );
  await page.keyboard.press("Backspace");
  await expect(codeErrorCount(page)).toBeVisible();
  await expect(schemaPauseNotice(page)).toBeVisible();
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
  await page.keyboard.insertText("}");
  await expect(codeErrorCount(page)).toHaveCount(0);
  await expect(schemaPauseNotice(page)).toHaveCount(0);
  expect(await wholeCode(page)).toBe(withWriters);

  // One undo on the canvas takes the last change back, in the text too.
  await leaveCode(page);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => wholeCode(page)).toBe(withHeading);
  await expect(tableNode(page, "authors")).toBeVisible();

  // Saved and opened again: every byte is as it was.
  await place.save();
  await expect.poll(() => place.readSavedCode(diagramId)).toBe(withHeading);
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Library");
  await showView(page, "Split");
  await expect.poll(() => wholeCode(page)).toBe(withHeading);
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
  await expect(codeErrorCount(page)).toHaveCount(0);
}

/** The code in a saved document's text. */
export const codeInDocument = (documentText: string | null): string | null | undefined =>
  (JSON.parse(documentText ?? "{}") as { dbml_text?: string | null }).dbml_text;
