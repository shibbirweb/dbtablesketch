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

/**
 * Focuses the editor with the cursor behind the first `found`, or at the end of the text, and waits
 * until its lines are drawn. Put several lines in with `pasteCode`.
 */
export async function putCursorBehind(page: Page, found: string | null): Promise<void> {
  const isFound = await codeText(page).evaluate(async (content, searched) => {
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
    for (let frame = 0; frame < 3; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return true;
  }, found);
  expect(isFound, `the code has ${found}`).toBe(true);
}

/**
 * Pastes at the cursor, as a person puts in several lines. `insertText` with line breaks changes the
 * page itself, and CodeMirror then reads all it has drawn again, without the empty lines at its top.
 */
export const pasteCode = (page: Page, text: string): Promise<void> =>
  codeText(page).evaluate((content, pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pasted);
    content.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
    );
  }, text);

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

/** One `dbml.*` message between the page and its core worker, without the whole text. */
type CodeMessage = { type: string; at: number; content: unknown };

/** Keeps the `dbml.*` messages of the page's workers, to read back; call it before the page opens. */
export async function recordCodeMessages(page: Page): Promise<() => Promise<CodeMessage[]>> {
  await page.addInitScript(() => {
    const messages: CodeMessage[] = [];
    (window as unknown as { codeMessages: CodeMessage[] }).codeMessages = messages;
    const keep = (message: unknown) => {
      const { type, event, payload } = (message ?? {}) as Record<string, unknown>;
      const name = type ?? event;
      if (typeof name === "string" && name.startsWith("dbml.")) {
        messages.push({ type: name, at: Math.round(performance.now()), content: payload });
      }
    };
    const PageWorker = window.Worker;
    window.Worker = new Proxy(PageWorker, {
      construct(target, workerArguments: [string | URL, WorkerOptions?]) {
        const worker = new target(...workerArguments);
        worker.addEventListener("message", (event) => keep(event.data));
        const postMessage = worker.postMessage.bind(worker) as (...values: unknown[]) => void;
        worker.postMessage = ((...values: unknown[]) => {
          keep(values[0]);
          postMessage(...values);
        }) as typeof worker.postMessage;
        return worker;
      },
    });
  });
  return () =>
    page.evaluate(() => (window as unknown as { codeMessages: CodeMessage[] }).codeMessages);
}

export const codeProblems = (page: Page) => page.getByTestId("code-problems");
export const codeErrorCount = (page: Page) => page.getByTestId("code-error-count");
export const schemaPauseNotice = (page: Page) => page.getByTestId("schema-pause-notice");
