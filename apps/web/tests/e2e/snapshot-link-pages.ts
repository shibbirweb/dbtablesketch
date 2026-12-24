// Steps of the snapshot link (PG-07.1, PG-07.2), shared by the design preview and the real editor.
import { expect, type Page } from "@playwright/test";

import { shareButton } from "./manage-access-pages";

export const snapshotDialog = (page: Page) => page.getByRole("dialog", { name: "Snapshot link" });
export const snapshotLinkField = (page: Page) =>
  snapshotDialog(page).getByRole("textbox", { name: "Link" });
export const copyButton = (page: Page) =>
  snapshotDialog(page).getByRole("button", { name: "Copy", exact: true });

export async function openSnapshotDialog(page: Page): Promise<void> {
  await shareButton(page).click();
  await expect(snapshotDialog(page)).toBeVisible();
}

/** The diagram a link holds, unpacked here with Node's own reader. */
export async function documentInLink(link: string): Promise<Record<string, unknown>> {
  const { inflateRawSync } = await import("node:zlib");
  const data = new URL(link).hash.replace("#snapshot=", "");
  return JSON.parse(inflateRawSync(Buffer.from(data, "base64url")).toString("utf8")) as Record<
    string,
    unknown
  >;
}
