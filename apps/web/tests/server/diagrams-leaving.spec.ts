// Leaving the editor of the server build inside the app (DM-03.6): with the diagram's autosave on,
// File > Close and the top bar logo save first and go back to the start page without asking; with
// autosave off they ask Save, Don't save or Cancel, as static mode does (PG-08.7). Each test starts
// its own fresh server (server-fixture.ts) and stores the online shop through the API.
import type { Page, Request } from "@playwright/test";

import {
  onlineShopId,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

/** The two ways back to the start page (PG-08.7): File > Close and the top bar logo. */
const waysBackToTheStartPage = [
  {
    wayName: "File > Close",
    goBack: async (page: Page) => {
      await page
        .getByRole("navigation", { name: "Menu" })
        .getByRole("button", { name: "File" })
        .click();
      await page.getByRole("menuitem", { name: "Close" }).click();
    },
  },
  {
    wayName: "the top bar logo",
    goBack: (page: Page) => page.getByRole("link", { name: "Back to your diagrams" }).click(),
  },
];

function isDiagramSave(request: Request): boolean {
  return request.method() === "PUT" && request.url().includes(`/api/diagrams/${onlineShopId}`);
}

/** Every save the page sends to the server, from now on. */
function recordSaves(page: Page): Request[] {
  const saves: Request[] = [];
  page.on("request", (request) => {
    if (isDiagramSave(request)) {
      saves.push(request);
    }
  });
  return saves;
}

async function expectTheStartPage(page: Page, origin: string): Promise<void> {
  await expect(page).toHaveURL(`${origin}/`);
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
}

/** File > Diagram settings, Autosave unchecked and Apply: only Save saves from now on. */
async function turnAutosaveOff(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  const autosave = dialog.getByRole("checkbox", { name: "Autosave" });
  await expect(autosave).toBeChecked();
  await autosave.uncheck();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toBeHidden();
}

for (const { wayName, goBack } of waysBackToTheStartPage) {
  test(`DM-03.6 ${wayName} with autosave on saves first and goes back to the start page with no question`, async ({
    page,
    server,
  }) => {
    await openOnlineShopFromServer(page);
    const saves = recordSaves(page);
    await renameDiagram(page, "Corner shop");

    // At once, before autosave's quiet second has passed.
    await goBack(page);
    await expectTheStartPage(page, server.origin);
    await expect(page.getByRole("dialog", { name: "Save changes before leaving?" })).toBeHidden();

    expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
    // One save, with the opened revision: never two at once, never a 409 (DM-03.7).
    expect(saves).toHaveLength(1);
    const [save] = saves;
    expect(new URL(save?.url() ?? "").searchParams.get("base_revision")).toBe("1");
    expect((await save?.response())?.status()).toBe(200);
  });

  test(`DM-03.6 ${wayName} with autosave off asks Save, Don't save or Cancel`, async ({
    page,
    server,
  }) => {
    await openOnlineShopFromServer(page);
    await turnAutosaveOff(page);
    await renameDiagram(page, "Corner shop");
    await expect(page.getByTestId("saved-state")).toHaveText(/^unsaved changes/);

    const question = page.getByRole("dialog", { name: "Save changes before leaving?" });
    await goBack(page);
    await expect(question).toContainText('Your changes to "Corner shop" are not saved');
    for (const buttonName of ["Cancel", "Don't save", "Save"]) {
      await expect(question.getByRole("button", { name: buttonName, exact: true })).toBeVisible();
    }
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await expect(page).toHaveURL(`${server.origin}/d/${onlineShopId}`);
    await expect(page.getByTestId("editor-title")).toHaveText("Corner shop");
    await expect(page.getByTestId("saved-state")).toHaveText(/^unsaved changes/);
    // Nothing was saved: the server still holds the opened version.
    expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });
  });
}
