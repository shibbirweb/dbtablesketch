// The right panel's tabs on the server build (NV-04.1), against the real binary: the open tab and
// the closed state are remembered in the browser over a plain reload.
import { openOnlineShopFromServer } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test("NV-04.1 the right panel's tab and closed state are remembered after a reload on the server build", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const panel = page.getByRole("complementary", { name: "Right panel" });
  const historyTab = panel.getByRole("tab", { name: "History" });
  const panelToggle = page.getByRole("button", { name: "Toggle the right panel" });
  await expect(panel.getByRole("tabpanel", { name: "Issues" })).toBeVisible();

  await historyTab.click();
  await expect(panel.getByRole("tabpanel", { name: "History" })).toContainText("No versions yet.");
  await expect(panel.getByRole("tabpanel", { name: "Issues" })).toHaveCount(0);
  await page.reload();
  await expect(historyTab).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("tabpanel", { name: "History" })).toContainText("No versions yet.");

  await panelToggle.click();
  await expect(panel).toHaveCount(0);
  await page.reload();
  await expect(panelToggle).toHaveAttribute("aria-pressed", "false");
  await expect(panel).toHaveCount(0);
  await panelToggle.click();
  await expect(historyTab).toHaveAttribute("aria-selected", "true");
});
