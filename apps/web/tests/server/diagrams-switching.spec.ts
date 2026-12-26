// Going from one diagram to another on the server build (NV-08): File > Switch diagram and the
// command palette list the signed-in user's diagrams, read only when they open; leaving saves
// first with autosave on and asks with it off (DM-03.6). The playground at /draw lists the
// diagrams of this browser and opens them there.
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { minutesAgo, saveDiagramsInBrowser } from "../e2e/browser-storage";
import { openSavedShopEditor, savedShopId } from "../e2e/saving-editor-pages";
import {
  allDiagramsItem,
  leaveQuestion,
  openSwitchDiagram,
  paletteGroup,
  searchInPalette,
  switchChoices,
  switchToDiagram,
} from "../e2e/switch-diagram-pages";
import { setUpThroughApi } from "./account-steps";
import {
  onlineShopId,
  openOnlineShop,
  renameDiagram,
  storedDiagram,
  storeOnlineShop,
  turnAutosaveOff,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

const blogText = readFileSync(
  new URL("../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);
const blogId = (JSON.parse(blogText) as { id: string }).id;

/** Stores the online shop and the blog on the server and opens the shop. */
async function openShopBesideBlog(page: Page): Promise<void> {
  await storeOnlineShop(page);
  const created = await page.request.post("/api/diagrams", {
    data: blogText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await openOnlineShop(page);
}

test("NV-08.1 Switch diagram lists the user's diagrams, read when the submenu opens, and Back returns", async ({
  page,
  server,
}) => {
  await openShopBesideBlog(page);
  let listRequestCount = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/diagrams" && request.method() === "GET") {
      listRequestCount += 1;
    }
  });
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await expect(page.getByRole("menuitem", { name: "Switch diagram" })).toBeVisible();
  expect(listRequestCount).toBe(0);
  await page.getByRole("menuitem", { name: "Switch diagram" }).click();
  await expect(switchChoices(page)).toHaveText([/^\s*Blog/]);
  expect(listRequestCount).toBe(1);

  await switchChoices(page).click();
  await expect(page).toHaveURL(`${server.origin}/d/${blogId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await page.goBack();
  await expect(page).toHaveURL(`${server.origin}/d/${onlineShopId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
});

test("NV-08.1 when the server does not answer, the submenu says so and keeps All diagrams", async ({
  page,
}) => {
  await openShopBesideBlog(page);
  await page.route("**/api/diagrams", (route) => route.abort());
  await openSwitchDiagram(page);
  await expect(page.getByText("Your diagrams could not be read. Try again later.")).toBeVisible();
  await expect(allDiagramsItem(page)).toBeVisible();
});

test("NV-08.2 NV-08.3 the palette opens a diagram by name, and with autosave on the open one is saved first", async ({
  page,
  server,
}) => {
  await openShopBesideBlog(page);
  await renameDiagram(page, "Corner shop");
  // At once, before autosave's quiet second has passed.
  await searchInPalette(page, "BLOG");
  await expect(paletteGroup(page, "Diagrams")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${server.origin}/d/${blogId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await expect(leaveQuestion(page)).toBeHidden();
  expect((await storedDiagram(page)).name).toBe("Corner shop");
});

test("NV-08.3 with autosave off switching asks, and Cancel stays on the diagram", async ({
  page,
  server,
}) => {
  await openShopBesideBlog(page);
  await turnAutosaveOff(page);
  await renameDiagram(page, "Corner shop");
  await switchToDiagram(page, blogId);
  await leaveQuestion(page).getByRole("button", { name: "Cancel" }).click();
  await expect(leaveQuestion(page)).toBeHidden();
  await expect(page).toHaveURL(`${server.origin}/d/${onlineShopId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Corner shop");
  expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });

  await switchToDiagram(page, blogId);
  await leaveQuestion(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(`${server.origin}/d/${blogId}`);
  expect((await storedDiagram(page)).name).toBe("Corner shop");
});

test("NV-08.1 on /draw Switch diagram lists this browser's diagrams and stays under /draw", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSavedShopEditor(page, "real", playgroundDiagrams);
  await saveDiagramsInBrowser(
    page,
    [
      {
        id: "inventory",
        name: "Inventory",
        dialect: "mysql",
        tableCount: 3,
        savedAt: minutesAgo(5),
      },
    ],
    playgroundDiagrams,
  );
  await openSwitchDiagram(page);
  await expect(switchChoices(page)).toHaveText([/^\s*Inventory\s*MySQL · 5 minutes ago\s*$/]);
  await switchChoices(page).click();
  await expect(page).toHaveURL(`${server.origin}/draw/d/inventory`);
  await expect(page.getByTestId("editor-title")).toHaveText("Inventory");
  await page.goBack();
  await expect(page).toHaveURL(`${server.origin}/draw/d/${savedShopId}`);

  await openSwitchDiagram(page);
  await allDiagramsItem(page).click();
  await expect(page).toHaveURL(`${server.origin}/draw`);
});
