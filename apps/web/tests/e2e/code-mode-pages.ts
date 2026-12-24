// The code editor on the design preview and on the real editor (CM-01, CM-02, CM-06), for the
// code mode tests.
import { expect, type Page } from "@playwright/test";

export type ViewName = "Canvas" | "Code" | "Split";

export const viewSwitch = (page: Page) => page.getByRole("group", { name: "Editor view" });
export const viewButton = (page: Page, view: ViewName) =>
  viewSwitch(page).getByRole("button", { name: view, exact: true });
export const codeRegion = (page: Page) => page.getByRole("region", { name: "Code", exact: true });
export const codeText = (page: Page) => page.getByRole("textbox", { name: "DBML code" });
export const codeScroller = (page: Page) => codeRegion(page).locator(".cm-scroller");
export const canvasRegion = (page: Page) => page.locator("[data-editor-region=canvas]");
export const divider = (page: Page) =>
  page.getByRole("separator", { name: "Resize the code editor" });
export const readOnlyBadge = (page: Page) => page.getByTestId("code-read-only");
/** The selected table on either canvas. */
export const selectedTableNode = (page: Page) =>
  page.locator(".svelte-flow__node.selected, [data-table-node][aria-pressed='true']");
/** What the canvas controls say the zoom is. */
export const zoomText = (page: Page) =>
  page.getByRole("toolbar", { name: "Canvas controls" }).getByText(/^\d+%/);

/** Chooses a view in the top bar; with the editor in it, waits for its text. */
export async function showView(page: Page, view: ViewName): Promise<void> {
  await viewButton(page, view).click();
  await expect(viewButton(page, view)).toHaveAttribute("aria-pressed", "true");
  if (view === "Canvas") {
    await expect(codeRegion(page)).toHaveCount(0);
  } else {
    await expect(codeText(page)).toContainText(/\S/);
  }
}

/** The part of a CodeMirror view these tests use, reached through its content element. */
type EditorViewInPage = {
  state: {
    doc: { toString: () => string };
    selection: { main: { head: number } };
  };
  dispatch: (change: { selection: { anchor: number }; scrollIntoView: boolean }) => void;
  focus: () => void;
};
type ContentElement = HTMLElement & { cmTile: { root: { view: EditorViewInPage } } };

/** The editor's whole text; the page itself holds only the lines in view. */
export const wholeCode = (page: Page): Promise<string> =>
  codeText(page).evaluate((content) =>
    (content as ContentElement).cmTile.root.view.state.doc.toString(),
  );

/** Focuses the editor with the cursor behind the first `found`, or at the end of the text. */
export async function putCursorBehind(page: Page, found: string | null): Promise<void> {
  const isFound = await codeText(page).evaluate((content, searched) => {
    const { view } = (content as ContentElement).cmTile.root;
    const text = view.state.doc.toString();
    const start = searched === null ? text.length : text.indexOf(searched);
    if (start < 0) {
      return false;
    }
    view.dispatch({
      selection: { anchor: start + (searched?.length ?? 0) },
      scrollIntoView: true,
    });
    view.focus();
    return true;
  }, found);
  expect(isFound, `the code has ${found}`).toBe(true);
}

/** The text between the cursor and the end of its line, and the line before the cursor. */
export const textAroundCursor = (page: Page): Promise<[string, string]> =>
  codeText(page).evaluate((content) => {
    const { state } = (content as ContentElement).cmTile.root.view;
    const text = state.doc.toString();
    const { head } = state.selection.main;
    const lineEnd = text.indexOf("\n", head);
    return [
      text.slice(text.lastIndexOf("\n", head - 1) + 1, head),
      text.slice(head, lineEnd < 0 ? undefined : lineEnd),
    ];
  });

/** Counts the `dbml.edit` requests the page sends to its workers; call it before the page opens. */
export async function countCodeEdits(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const counter = window as unknown as { codeEditCount: number };
    counter.codeEditCount = 0;
    const postMessage = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...message: unknown[]) {
      if ((message[0] as { type?: string } | null)?.type === "dbml.edit") {
        counter.codeEditCount += 1;
      }
      return (postMessage as (...values: unknown[]) => void).apply(this, message);
    } as typeof postMessage;
  });
  return () => page.evaluate(() => (window as unknown as { codeEditCount: number }).codeEditCount);
}

export const codeProblems = (page: Page) => page.getByTestId("code-problems");
export const codeErrorCount = (page: Page) => page.getByTestId("code-error-count");
export const schemaPauseNotice = (page: Page) => page.getByTestId("schema-pause-notice");
