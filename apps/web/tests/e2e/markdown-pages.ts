// Steps of Share > Copy as Markdown (SH-04.1), shared by the design preview and the server build.
import { expect, type Page } from "@playwright/test";

import { clipboardText, shareButton, toastText } from "./manage-access-pages";

export const markdownDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Copy as Markdown" });
const markdownField = (page: Page, name: "Link" | "Image with link") =>
  markdownDialog(page).getByRole("textbox", { name, exact: true });

export async function openMarkdownDialog(page: Page): Promise<void> {
  await shareButton(page).click();
  await page.getByRole("menuitem", { name: "Copy as Markdown" }).click();
  await expect(markdownDialog(page)).toBeVisible();
}

/** Both texts are shown and copied; `linkText` is the diagram's name as the Markdown has it. */
export async function checkMarkdownIsCopied(
  page: Page,
  shareLink: string,
  linkText: string,
): Promise<void> {
  const imageAddress = `${shareLink.replace("/s/", "/api/shared/")}/image.png`;
  const texts = [
    { field: "Link", button: "Copy the link", markdown: `[${linkText}](${shareLink})` },
    {
      field: "Image with link",
      button: "Copy the image with link",
      markdown: `[![${linkText}](${imageAddress})](${shareLink})`,
    },
  ] as const;
  for (const { field, button, markdown } of texts) {
    await expect(markdownField(page, field)).toHaveValue(markdown);
    await expect(markdownField(page, field)).toHaveAttribute("readonly", "");
    await markdownDialog(page).getByRole("button", { name: button }).click();
    await expect(toastText(page, "Markdown copied").first()).toBeVisible();
    await expect.poll(() => clipboardText(page)).toBe(markdown);
  }

  // As on a server without HTTPS.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }),
  );
  for (const { field, button, markdown } of texts) {
    await markdownDialog(page).getByRole("button", { name: button }).click();
    await expect(toastText(page, "The Markdown was not copied").first()).toBeVisible();
    await expect(markdownField(page, field)).toBeFocused();
    const selected = await markdownField(page, field).evaluate((element: HTMLTextAreaElement) =>
      element.value.slice(element.selectionStart, element.selectionEnd),
    );
    expect(selected).toBe(markdown);
  }

  await page.keyboard.press("Escape");
  await expect(markdownDialog(page)).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();
}
