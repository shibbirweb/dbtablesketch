// Steps of Share and Manage access (SH-02, DM-09), shared by the design preview and the server
// build: the same screens on a diagram that starts private.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

import { chooseFileMenuItem } from "./diagram-files";

export const shareButton = (page: Page) => page.getByRole("button", { name: "Share", exact: true });
export const accessDialog = (page: Page) => page.getByRole("dialog", { name: "Manage access" });
export const newLinkDialog = (page: Page) => page.getByRole("dialog", { name: "Make a new link?" });
export const publicBadge = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: "Public diagram, manage access" });
export const linkField = (page: Page) => accessDialog(page).getByRole("textbox", { name: "Link" });
export const accessChoice = (page: Page, choice: "Private" | "Public") =>
  page
    .getByRole("radiogroup", { name: /^(General|View) access$/ })
    .getByRole("radio", { name: choice, exact: true });
export const toastText = (page: Page, text: string) => page.getByText(text, { exact: true });

const shareLinkPattern = /^https?:\/\/[^/]+(\/.*)?\/s\/[\w-]{22}$/;

export async function openManageAccess(page: Page): Promise<void> {
  await shareButton(page).click();
  await page.getByRole("menuitem", { name: "Manage access" }).click();
  await expect(accessDialog(page)).toBeVisible();
}

/** The link in the dialog, once the diagram is public. */
export async function shownLink(page: Page): Promise<string> {
  await expect(linkField(page)).toHaveValue(shareLinkPattern);
  return linkField(page).inputValue();
}

export async function allowClipboard(page: Page): Promise<void> {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
}

export const clipboardText = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const clearClipboard = (page: Page) => page.evaluate(() => navigator.clipboard.writeText("-"));

/** SH-02.1: what needs a public diagram is disabled, with the reason, until it is public. */
export async function checkShareMenuOfAPrivateDiagram(page: Page): Promise<void> {
  await shareButton(page).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Manage access",
    "Copy link",
    "Copy as Markdown",
    "Embed",
  ]);
  for (const name of ["Copy link", "Copy as Markdown", "Embed"]) {
    const entry = menu.getByRole("menuitem", { name });
    await expect(entry).toHaveAttribute("aria-disabled", "true");
    await expect(entry).toHaveAccessibleDescription("Make the diagram public to share it.");
  }
  await expect(menu.getByText("Make the diagram public to share it.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
}

/** SH-02.2, SH-02.3, DM-09.1: Public shows the link and the badge at once, Private takes them away. */
export async function checkPublicAndPrivate(page: Page): Promise<void> {
  await allowClipboard(page);
  await expect(publicBadge(page)).toHaveCount(0);
  await openManageAccess(page);
  await expect(accessChoice(page, "Private")).toBeChecked();
  await expect(accessChoice(page, "Private")).toHaveAccessibleDescription("Only you can open it");
  await expect(accessChoice(page, "Public")).toHaveAccessibleDescription(
    "Anyone with the link can view it",
  );
  await expect(linkField(page)).toHaveCount(0);

  await accessChoice(page, "Public").check();
  const link = await shownLink(page);
  await expect(linkField(page)).toHaveAttribute("readonly", "");
  await clearClipboard(page);
  await accessDialog(page).getByRole("button", { name: "Copy", exact: true }).click();
  await expect(toastText(page, "Link copied").first()).toBeVisible();
  expect(await clipboardText(page)).toBe(link);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  await expect(publicBadge(page)).toBeVisible();

  await clearClipboard(page);
  await shareButton(page).click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect.poll(() => clipboardText(page)).toBe(link);

  await openManageAccess(page);
  await accessChoice(page, "Private").check();
  await expect(linkField(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  await expect(publicBadge(page)).toHaveCount(0);
}

/** DM-09.2: the badge opens Manage access by click, Enter and Space, and gets the focus back. */
export async function checkBadgeOpensManageAccess(page: Page): Promise<void> {
  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  await shownLink(page);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);

  const badge = publicBadge(page);
  await expect(badge).toHaveText("Public");
  for (const open of [
    () => badge.click(),
    () => badge.press("Enter"),
    () => badge.press("Space"),
  ]) {
    await open();
    await expect(accessDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(accessDialog(page)).toHaveCount(0);
    await expect(badge).toBeFocused();
  }
  // Without the badge the focus goes to Share.
  await badge.click();
  await accessChoice(page, "Private").check();
  await expect(linkField(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();
}

/** SH-02.4: New link asks, Cancel keeps the link, and confirming shows another; returns both. */
export async function checkNewLink(page: Page): Promise<{ oldLink: string; newLink: string }> {
  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  const oldLink = await shownLink(page);
  const newLinkButton = accessDialog(page).getByRole("button", { name: "New link" });
  await newLinkButton.click();
  await expect(newLinkDialog(page)).toContainText("The current link and its embeds stop working.");
  await newLinkDialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(newLinkDialog(page)).toHaveCount(0);
  await expect(newLinkButton).toBeFocused();
  await expect(linkField(page)).toHaveValue(oldLink);

  await newLinkButton.click();
  // Escape closes the question alone.
  await page.keyboard.press("Escape");
  await expect(newLinkDialog(page)).toHaveCount(0);
  await expect(accessDialog(page)).toBeVisible();

  await newLinkButton.click();
  await newLinkDialog(page).getByRole("button", { name: "New link" }).click();
  await expect(newLinkDialog(page)).toHaveCount(0);
  await expect(linkField(page)).not.toHaveValue(oldLink);
  return { oldLink, newLink: await shownLink(page) };
}

/** SH-02.5: View access in Diagram settings, which is no undo step and leaves nothing unsaved. */
export async function checkViewAccessInSettings(page: Page): Promise<void> {
  const settings = page.getByRole("dialog", { name: "Diagram settings" });
  const apply = settings.getByRole("button", { name: "Apply" });
  for (const choice of ["Public", "Private"] as const) {
    await chooseFileMenuItem(page, "Diagram settings");
    await expect(settings.getByRole("radiogroup", { name: "View access" })).toBeVisible();
    await expect(apply).toBeDisabled();
    await accessChoice(page, choice).check();
    await apply.click();
    await expect(settings).toHaveCount(0);
    await expect(publicBadge(page)).toHaveCount(choice === "Public" ? 1 : 0);
    await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "Edit" })
      .click();
    await expect(page.getByRole("menuitem", { name: /^Undo/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
  }
}

/** SH-02.6: the menu and the dialog without a pointer. */
export async function checkSharingByKeyboard(page: Page): Promise<void> {
  await shareButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Manage access" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Manage access" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(accessDialog(page)).toBeVisible();
  await accessChoice(page, "Private").focus();
  await page.keyboard.press("ArrowDown");
  await expect(accessChoice(page, "Public")).toBeChecked();
  await expect(accessChoice(page, "Public")).toBeFocused();
  await shownLink(page);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();

  // Public now, so the arrow keys reach Copy link too.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Manage access" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Copy link" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(shareButton(page)).toBeFocused();
}

/**
 * An open menu sits outside the page's landmarks, as every popup does. The embed in a frame is a page
 * of its own with landmarks of the same names, and has its own check (sharing-embed.spec.ts).
 */
export async function expectNoAxeViolations(
  page: Page,
  where: string,
  isMenuOpen = false,
): Promise<void> {
  const builder = new AxeBuilder({ page }).exclude("iframe");
  const { violations } = await (isMenuOpen ? builder.disableRules("region") : builder).analyze();
  expect(violations, `${where}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
}

/** The themes axe checks, each with the choice the editor is left with. */
export const sharingThemes = [
  { colorScheme: "light", choice: "Public" },
  { colorScheme: "dark", choice: "Private" },
] as const;

/** SH-02.6: axe on the menu, the dialog, its question and the badge, in one theme. */
export async function checkSharingWithAxe(
  page: Page,
  { colorScheme, choice }: (typeof sharingThemes)[number],
): Promise<void> {
  await page.emulateMedia({ colorScheme });
  await shareButton(page).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expectNoAxeViolations(page, `the Share menu (${colorScheme})`, true);
  await page.getByRole("menuitem", { name: "Manage access" }).click();
  await expect(accessDialog(page)).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await accessChoice(page, "Public").check();
  await shownLink(page);
  await expectNoAxeViolations(page, `Manage access, public (${colorScheme})`);
  await accessDialog(page).getByRole("button", { name: "New link" }).click();
  await expect(newLinkDialog(page)).toBeVisible();
  await expectNoAxeViolations(page, `the new link question (${colorScheme})`);
  await newLinkDialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(newLinkDialog(page)).toHaveCount(0);
  await accessChoice(page, choice).check();
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  await expect(publicBadge(page)).toHaveCount(choice === "Public" ? 1 : 0);
  await expectNoAxeViolations(page, `the editor, ${choice} (${colorScheme})`);
}
