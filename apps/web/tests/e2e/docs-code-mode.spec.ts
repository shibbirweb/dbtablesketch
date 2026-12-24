// The docs in front of an editor that shows its code (DC-01.3 with CM-01 and CM-04), the same steps on
// the design preview and on a diagram of this browser: what was typed a moment ago gets into the docs,
// the code rests behind them, and its text, cursor and errors are there on the way back.
import { expect, test, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";
import {
  canvasRegion,
  codeErrorCount,
  codeRegion,
  codeText,
  pasteCode,
  putCursorBehind,
  recordCodeMessages,
  selectedTableNode,
  showView,
  textAroundCursor,
  viewButton,
  wholeCode,
} from "./code-mode-pages";
import { docsTable } from "./docs-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const openDocs = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Docs", exact: true }).click();
const backToDiagram = (page: Page) => page.getByRole("link", { name: "Back to diagram" }).click();

const newTable = "\n\nTable gift_cards {\n  id bigint [pk]\n  code varchar(40)\n}\n";

for (const side of sides) {
  test(`DC-01.3 CM-04.6 code typed just before the docs open is in them, and the code rests behind them, ${side}`, async ({
    page,
  }) => {
    const codeMessages = await recordCodeMessages(page);
    await openSample(page, side);
    await showView(page, "Split");
    await putCursorBehind(page, null);
    await pasteCode(page, newTable);
    await page.keyboard.type("// cards");
    await openDocs(page);
    await expect(docsTable(page, "users")).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "gift_cards" })).toBeVisible();
    await expect(codeText(page)).toHaveCount(0);

    // Keys are the docs' alone, and nothing more is asked of the code.
    await page.waitForTimeout(600);
    const sentBefore = (await codeMessages()).length;
    expect(sentBefore).toBeGreaterThan(0);
    await page.keyboard.press("t");
    await page.keyboard.press("Shift+Alt+f");
    await page.keyboard.press("ControlOrMeta+z");
    await docsTable(page, "orders").getByRole("link").first().click();
    await expect(
      page.getByRole("heading", { level: 1, name: "orders", exact: true }),
    ).toBeVisible();
    await page.waitForTimeout(600);
    expect((await codeMessages()).slice(sentBefore)).toEqual([]);

    await backToDiagram(page);
    await expect(codeText(page)).toContainText("gift_cards");
    expect(await wholeCode(page)).toContain("code varchar(40)");
    expect((await textAroundCursor(page))[0]).toBe("// cards");
    await expect(viewButton(page, "Split")).toHaveAttribute("aria-pressed", "true");
    // The code still leads: what is typed now changes the diagram.
    await putCursorBehind(page, "code varchar(40)");
    await page.keyboard.type(" [unique]");
    await openDocs(page);
    await page.getByRole("main").getByRole("link", { name: "gift_cards" }).click();
    await expect(page.locator('[id="column-code"]')).toContainText("UK");
  });

  test(`DC-01.3 CM-05.5 with an error in the code the docs show the last good diagram, and the error is there on the way back, ${side}`, async ({
    page,
  }) => {
    await openSample(page, side);
    await showView(page, "Split");
    await putCursorBehind(page, null);
    await pasteCode(page, "\n\nTable broken {\n  id bigint\n");
    await expect(codeErrorCount(page)).toBeVisible();
    await openDocs(page);
    await expect(docsTable(page, "orders")).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "broken" })).toHaveCount(0);

    await backToDiagram(page);
    await expect(codeErrorCount(page)).toBeVisible();
    expect(await wholeCode(page)).toContain("Table broken {");
    await putCursorBehind(page, null);
    await page.keyboard.type("}");
    await expect(codeErrorCount(page)).toHaveCount(0);
  });

  test(`DC-07.3 Show on canvas brings the canvas back beside the code, ${side}`, async ({
    page,
  }) => {
    await openSample(page, side);
    await showView(page, "Code");
    await expect(canvasRegion(page)).toHaveCount(0);
    await openDocs(page);
    await docsTable(page, "suppliers").getByRole("link").first().click();
    await page.getByRole("link", { name: "Show on canvas", exact: true }).click();
    await expect(viewButton(page, "Split")).toHaveAttribute("aria-pressed", "true");
    await expect(codeRegion(page)).toBeVisible();
    await expect(selectedTableNode(page)).toHaveCount(1);
    await expect(card(page, "suppliers")).toBeInViewport();
  });

  test(`CM-07.1 DC-07.2 a table's menu has Show in code, then View docs, ${side}`, async ({
    page,
  }) => {
    await openSample(page, side);
    await card(page, "orders").click({ button: "right", position: { x: 40, y: 12 } });
    const names = await page.getByRole("menuitem").allInnerTexts();
    const showInCode = names.findIndex((name) => name.trim() === "Show in code");
    expect(showInCode).toBeGreaterThan(-1);
    expect(names[showInCode + 1]?.trim()).toBe("View docs");
  });
}
