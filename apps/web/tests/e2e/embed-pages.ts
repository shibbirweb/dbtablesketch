// Steps of the embed and its dialog (SH-03), shared by the design preview and the server build. The
// embed is looked at on its own or inside another page, so the steps take the frame it is in.
import { expect, type Frame, type Page } from "@playwright/test";

import { shareButton, toastText } from "./manage-access-pages";

type View = { x: number; y: number; zoom: number };

export const embedBar = (frame: Frame) => frame.getByRole("toolbar", { name: "Diagram controls" });
export const barButton = (frame: Frame, name: string) =>
  embedBar(frame).getByRole("button", { name, exact: true });
export const openInApp = (frame: Frame) =>
  embedBar(frame).getByRole("link", { name: "Open in DBTableSketch" });
export const embedDialog = (page: Page) => page.getByRole("dialog", { name: "Embed the diagram" });
export const snippetField = (page: Page) =>
  embedDialog(page).getByRole("textbox", { name: "HTML for the page" });

export async function expectEmbed(frame: Frame, diagramName: string): Promise<void> {
  await expect(frame.getByTestId("shared-diagram-name")).toHaveText(diagramName);
  await expect(frame.locator("[data-table-node]").first()).toBeVisible();
  await expect(frame.getByTestId("drawing-progress")).toHaveCount(0);
  await expect(embedBar(frame)).toBeVisible();
}

/** Where the canvas looks. */
export async function embedView(frame: Frame): Promise<View> {
  return frame.locator(".svelte-flow__viewport").evaluate((viewport) => {
    const matrix = new DOMMatrix(getComputedStyle(viewport).transform);
    return { x: matrix.e, y: matrix.f, zoom: matrix.a };
  });
}

/** An empty spot of the canvas, in the coordinates of the page the frame is in. */
async function emptySpot(frame: Frame): Promise<{ x: number; y: number }> {
  const spot = await frame.evaluate(() => {
    for (let y = 10; y < innerHeight - 70; y += 7) {
      for (let x = 10; x < innerWidth - 70; x += 7) {
        const isEmpty = !document
          .elementFromPoint(x, y)
          ?.closest(".svelte-flow__node, [data-group-region], svg, [role=toolbar]");
        if (isEmpty) {
          return { x, y };
        }
      }
    }
    return null;
  });
  if (spot === null) {
    throw new Error("No empty spot in the embed");
  }
  if (frame.parentFrame() === null) {
    return spot;
  }
  const frameBox = await (await frame.frameElement()).boundingBox();
  return { x: spot.x + (frameBox?.x ?? 0), y: spot.y + (frameBox?.y ?? 0) };
}

/** SH-03.2: only the canvas and the bar, which zooms and fits; dragging pans and the wheel zooms. */
export async function checkEmbedCanBeLookedAt(page: Page, frame: Frame): Promise<void> {
  // The view moves at once, without a glide to wait for.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const barEntries = embedBar(frame).locator("button, a");
  await expect(barEntries).toHaveCount(5);
  await expect(frame.getByRole("toolbar")).toHaveCount(1);
  for (const role of ["banner", "navigation", "menu", "textbox", "searchbox"] as const) {
    await expect(frame.getByRole(role)).toHaveCount(0);
  }
  await expect(frame.locator("[data-minimap]")).toHaveCount(0);

  await barButton(frame, "Fit to view").click();
  const fitted = await embedView(frame);
  await barButton(frame, "Zoom in").click();
  await expect.poll(async () => (await embedView(frame)).zoom).toBeGreaterThan(fitted.zoom);
  await barButton(frame, "Fit to view").click();
  await expect.poll(() => embedView(frame)).toEqual(fitted);
  await barButton(frame, "Zoom out").click();
  await expect.poll(async () => (await embedView(frame)).zoom).toBeLessThan(fitted.zoom);

  const beforePan = await embedView(frame);
  const start = await emptySpot(frame);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y + 40, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const view = await embedView(frame);
      return [Math.round(view.x - beforePan.x), Math.round(view.y - beforePan.y)];
    })
    .toEqual([60, 40]);

  // One notch of a mouse wheel, then a pinch, which browsers send as a wheel with Ctrl.
  const beforeWheel = await embedView(frame);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => (await embedView(frame)).zoom).toBeGreaterThan(beforeWheel.zoom);
  const beforePinch = await embedView(frame);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 40);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await embedView(frame)).zoom).toBeLessThan(beforePinch.zoom);
}

/** SH-03.2, SH-01.5: dragging a table, the editing keys and a right-click change nothing. */
export async function checkEmbedCannotBeEdited(page: Page, frame: Frame): Promise<void> {
  await barButton(frame, "Fit to view").click();
  const tables = await frame.locator("[data-table-node]").count();
  const header = frame.locator('[data-table-node="orders"] .table-header');
  const transformOf = () =>
    frame
      .locator('.svelte-flow__node:has([data-table-node="orders"])')
      .evaluate((node) => (node as HTMLElement).style.transform);
  const place = await transformOf();
  await header.click();
  await expect(frame.locator(".svelte-flow__node.selected")).toHaveCount(1);
  const box = await header.boundingBox();
  const grip = { x: (box?.x ?? 0) + 30, y: (box?.y ?? 0) + (box?.height ?? 0) / 2 };
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x + 50, grip.y + 40, { steps: 5 });
  await page.mouse.up();
  await header.click();
  for (const key of ["Delete", "Backspace", "t", "n", "ControlOrMeta+d", "F2"]) {
    await page.keyboard.press(key);
  }
  await header.click({ button: "right" });
  await expect(frame.getByRole("menu")).toHaveCount(0);
  await expect(frame.getByRole("textbox")).toHaveCount(0);
  await expect(frame.locator("[data-table-node]")).toHaveCount(tables);
  expect(await transformOf()).toBe(place);
}

/** SH-03.2: in a small frame every entry of the bar is inside it and nothing scrolls. */
export async function checkEmbedFitsASmallFrame(page: Page, frame: Frame): Promise<void> {
  await page.setViewportSize({ width: 300, height: 200 });
  await expect(barButton(frame, "Full screen")).toBeVisible();
  for (const entry of await embedBar(frame).locator("button, a").all()) {
    const box = await entry.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(300);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(200);
  }
  const scrollSize = await frame.evaluate(() => {
    const { scrollWidth, scrollHeight } = document.documentElement;
    return [scrollWidth, scrollHeight];
  });
  expect(scrollSize).toEqual([300, 200]);
}

/** SH-03.2: the embed's theme is the system's, whatever this browser keeps for the app. */
export async function checkEmbedFollowsTheSystemTheme(page: Page, frame: Frame): Promise<void> {
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(frame.locator("html")).toHaveClass(
      colorScheme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/,
    );
  }
}

/** Share > Embed; returns the frame of the dialog's preview once it shows the diagram. */
export async function openEmbedDialog(page: Page, diagramName: string): Promise<Frame> {
  await shareButton(page).click();
  await page.getByRole("menuitem", { name: "Embed" }).click();
  await expect(embedDialog(page)).toBeVisible();
  const preview = embedDialog(page).locator('iframe[title="Preview of the embed"]');
  const frame = await (await preview.elementHandle())?.contentFrame();
  if (!frame) {
    throw new Error("The Embed dialog has no preview");
  }
  await expectEmbed(frame, diagramName);
  return frame;
}

/** SH-03.1: Copy says so, and a browser that refuses gets the HTML selected. */
export async function checkSnippetIsCopied(page: Page, snippet: string): Promise<void> {
  await expect(snippetField(page)).toHaveValue(snippet);
  await expect(snippetField(page)).toHaveAttribute("readonly", "");
  const copyButton = embedDialog(page).getByRole("button", { name: "Copy", exact: true });
  await copyButton.click();
  await expect(toastText(page, "HTML copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(snippet);

  // As on a server without HTTPS.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }),
  );
  await copyButton.click();
  await expect(toastText(page, "The HTML was not copied")).toBeVisible();
  await expect(snippetField(page)).toBeFocused();
  const selected = await snippetField(page).evaluate((field: HTMLTextAreaElement) =>
    field.value.slice(field.selectionStart, field.selectionEnd),
  );
  expect(selected).toBe(snippet);
}
