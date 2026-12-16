// The source link in server mode (SV-09.2, SV-09.3): the footer of /setup, /login and the
// dashboard, the dashboard's header and Help > About all link what `GET /api/instance/public`
// answers as `source_url`: the exact commit the server was built from (CI builds it with
// DBTABLESKETCH_COMMIT), or DBTABLESKETCH_SOURCE_URL when the admin sets it.
import type { APIRequestContext, Page } from "@playwright/test";

import { admin, setUpThroughApi, signInPage } from "./account-steps";
import { onlineShopText, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";

/** The link of a build made from a known commit (SV-09.1). */
const exactSourceLink = /^https:\/\/github\.com\/shibbirweb\/dbtablesketch\/tree\/[0-9a-f]{40}$/;

/** A modified build's own source, as an admin would set it. */
const modifiedSourceUrl = "https://git.example.com/fork";

/** The `source_url` the server answers to anyone, signed in or not. */
async function publicSourceUrl(request: APIRequestContext): Promise<string> {
  const answer = await request.get("/api/instance/public");
  expect(answer.status()).toBe(200);
  const body = (await answer.json()) as { source_url?: unknown };
  expect(typeof body.source_url).toBe("string");
  return body.source_url as string;
}

/** The page's footer links the source, opening it in a new tab. */
async function expectFooterLink(page: Page, sourceUrl: string): Promise<void> {
  const link = page.getByTestId("source-code-footer").getByRole("link", { name: "Source code" });
  await expect(link).toHaveAttribute("href", sourceUrl);
  await expect(link).toHaveAttribute("target", "_blank");
}

/** Opens Help > About in the editor and checks its source link. */
async function expectAboutLink(page: Page, sourceUrl: string): Promise<void> {
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("menuitem", { name: "About DBTableSketch" }).click();
  const about = page.getByRole("dialog", { name: "About DBTableSketch" });
  await expect(about.getByRole("link", { name: "Source code" })).toHaveAttribute("href", sourceUrl);
}

/**
 * Opens the dashboard, signed in, and checks its header's and footer's source links. Tests open it
 * before any diagram, since entering the dashboard reopens the diagram opened last (PG-08.9).
 */
async function expectDashboardLinks(page: Page, sourceUrl: string): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Source code" })).toHaveAttribute(
    "href",
    sourceUrl,
  );
  await expectFooterLink(page, sourceUrl);
}

test("SV-09.2 the setup and login pages show the source link in their footer", async ({
  page,
  request,
}) => {
  const sourceUrl = await publicSourceUrl(request);
  expect(sourceUrl).toMatch(exactSourceLink);

  await page.goto("/setup");
  await expect(page.getByRole("heading", { name: "Set up this server" })).toBeVisible();
  await expectFooterLink(page, sourceUrl);

  await setUpThroughApi(request);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expectFooterLink(page, sourceUrl);
  // The page's own browser stayed signed out the whole time.
  expect((await page.request.get("/api/auth/session")).status()).toBe(401);
});

test("SV-09.2 the dashboard footer and Help > About link the source in server mode", async ({
  page,
}) => {
  const sourceUrl = await publicSourceUrl(page.request);
  expect(sourceUrl).toMatch(exactSourceLink);
  await storeOnlineShop(page);
  await expectDashboardLinks(page, sourceUrl);
  await openOnlineShop(page);
  await expectAboutLink(page, sourceUrl);
});

test.describe("with DBTABLESKETCH_SOURCE_URL", () => {
  test.use({ serverSettings: { DBTABLESKETCH_SOURCE_URL: modifiedSourceUrl } });

  test("SV-09.3 DBTABLESKETCH_SOURCE_URL points every source link at the setting", async ({
    page,
    request,
  }) => {
    expect(await publicSourceUrl(request)).toBe(modifiedSourceUrl);

    await page.goto("/setup");
    await expectFooterLink(page, modifiedSourceUrl);

    await setUpThroughApi(request);
    await page.goto("/login");
    await expectFooterLink(page, modifiedSourceUrl);

    await signInPage(page, admin);
    await expectDashboardLinks(page, modifiedSourceUrl);

    const created = await page.request.post("/api/diagrams", {
      data: onlineShopText,
      headers: { "Content-Type": "application/json" },
    });
    expect(created.status()).toBe(201);
    await openOnlineShop(page);
    await expectAboutLink(page, modifiedSourceUrl);
  });
});
