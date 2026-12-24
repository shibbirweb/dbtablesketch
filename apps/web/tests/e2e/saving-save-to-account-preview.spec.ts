// Save to account on the design preview (PG-03.1): `?show=playground` shows it as a server's
// playground does, with the sign-in step. Everywhere else in the static build there is none.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { chooseFileMenuItem } from "./diagram-files";
import { fileMenuButton } from "./saving-editor-pages";

test("PG-03.1 the preview shows Save to account in the top bar and the File menu, then the sign-in step", async ({
  page,
}) => {
  await page.goto(`${basePath}/d/online-shop?show=playground`);
  const button = page.getByRole("button", { name: "Save to account", exact: true });
  const signInHeading = page.getByRole("heading", { name: "Sign in" });

  await button.click();
  await expect(signInHeading).toBeVisible();
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(signInHeading).toHaveCount(0);

  await chooseFileMenuItem(page, "Save to account");
  await expect(signInHeading).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(signInHeading).toHaveCount(0);
  await expect(page.getByText("Saved to your account", { exact: true })).toBeVisible();
});

test("PG-03.1 the static build's preview has no Save to account of its own", async ({ page }) => {
  await page.goto(`${basePath}/d/online-shop`);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(page.getByRole("button", { name: "Save to account" })).toHaveCount(0);
  await fileMenuButton(page).click();
  await expect(page.getByRole("menuitem", { name: "Save as..." })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Save to account" })).toHaveCount(0);
});
