// The settings pages (/settings/...) of the server build against the real binary (SV-05.1 and
// the page half of SV-05.5). Each test starts its own fresh server (server-fixture.ts) and sets it
// up through the API with `request`, whose cookies are the admin's own; the page signs in with
// its own context, as the admin or as a member made through sign-up.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import {
  admin,
  member,
  openInstanceSettings,
  openSignUpThroughApi,
  setUpThroughApi,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { expect, test } from "./server-fixture";

function profileSection(page: Page) {
  return page.getByRole("region", { name: "Profile" });
}

function accountEmailInput(page: Page) {
  return profileSection(page).getByLabel("Email");
}

function settingsNavigation(page: Page) {
  return page.getByRole("navigation", { name: "Settings sections" });
}

async function expectNoAxeViolations(page: Page, where: string): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, `${where}: ${JSON.stringify(results.violations, null, 2)}`).toEqual(
    [],
  );
}

test("SV-05.1 the admin sees Instance, saves public sign-up and sees it after a reload", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);

  await page.goto("/settings");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(accountEmailInput(page)).toHaveValue(admin.email);
  await settingsNavigation(page).getByRole("link", { name: "Instance" }).click();
  await expect(page).toHaveURL(`${server.origin}/settings/instance`);

  const signUpSwitch = page.getByRole("switch", { name: "Public sign-up" });
  await expect(signUpSwitch).not.toBeChecked();
  // The update check modes (SV-08.1), off on a new instance.
  await expect(page.getByRole("radio")).toHaveCount(3);
  await expect(page.getByRole("radio", { name: "Off" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Manual" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "Daily" })).not.toBeChecked();
  await signUpSwitch.check();
  const saveAnswer = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/instance/settings") && response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Save" }).click();
  expect((await saveAnswer).status()).toBe(200);
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");

  await page.reload();
  await expect(page.getByRole("switch", { name: "Public sign-up" })).toBeChecked();
  const savedSettings = await request.get("/api/instance/settings");
  expect(await savedSettings.json()).toEqual({
    sign_up_open: true,
    playground_open: true,
    playground_table_cap: null,
    snapshot_expiry: false,
    update_check: "off",
  });
});

test("SV-05.1 a member sees no Instance link and is sent from /settings/instance to /settings/account", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);

  await page.goto("/settings/account");
  await expect(profileSection(page).getByLabel("Name")).toHaveValue(member.name);
  await expect(accountEmailInput(page)).toHaveValue(member.email);
  await expect(settingsNavigation(page).getByRole("link", { name: "Account" })).toBeVisible();
  await expect(settingsNavigation(page).getByRole("link", { name: "Instance" })).toHaveCount(0);

  await page.goto("/settings/instance");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("switch", { name: "Public sign-up" })).toHaveCount(0);
});

test("SV-05.1 the start page links to the settings", async ({ page, request, server }) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);

  await page.goto("/");
  await page.getByRole("link", { name: "Settings" }).click();

  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
});

test("SV-05.5 a new instance shows sign-up off and the admin turns it on", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);

  await openInstanceSettings(page);
  const signUpSwitch = page.getByRole("switch", { name: "Public sign-up" });
  await expect(signUpSwitch).not.toBeChecked();
  const publicBefore = await request.get("/api/instance/public");
  expect(await publicBefore.json()).toEqual({
    sign_up_open: false,
    source_url: expect.any(String),
  });

  await signUpSwitch.check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");

  const publicAfter = await request.get("/api/instance/public");
  expect(await publicAfter.json()).toEqual({
    sign_up_open: true,
    source_url: expect.any(String),
  });
});

test("SV-05.1 the account and instance settings pages pass axe", async ({ page, request }) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);

  await page.goto("/settings/account");
  await expect(accountEmailInput(page)).toHaveValue(admin.email);
  await expectNoAxeViolations(page, "/settings/account");

  await openInstanceSettings(page);
  await expectNoAxeViolations(page, "/settings/instance");
});
