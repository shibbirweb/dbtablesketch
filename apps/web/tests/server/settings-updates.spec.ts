// The update check on /settings/instance (SV-08, the page half) against the real binary. The e2e
// binary is a `dev` build (decision D2 of the update-check plan), so it never asks GitHub; every
// other result comes from routing the app's own `/api/instance/update-check` answers (decision
// D3). No test reaches GitHub. Times show in UTC, so the formatted text is the same everywhere.
import AxeBuilder from "@axe-core/playwright";
import type { APIRequestContext, Page, Route } from "@playwright/test";

import {
  admin,
  openInstanceSettings,
  openSignUpThroughApi,
  setUpThroughApi,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { expect, test } from "./server-fixture";

test.use({ timezoneId: "UTC", locale: "en-US" });

const releaseUrl = "https://github.com/shibbirweb/dbtablesketch/releases/tag/v0.3.1";

/** The notes of the routed release: Markdown with HTML in it, which must show as text. */
const releaseNotes = "## Fixed\n\n- Saving keeps the <b>bold</b> notes as text.";

/** An answer of `/api/instance/update-check` in the server's wire format. */
type UpdateCheckAnswer = {
  mode: "off" | "manual" | "daily";
  running_version: string;
  channel: "stable" | "beta" | "dev";
  install_method: "docker" | "binary";
  result: Record<string, string> | null;
};

const newerReleaseResult = {
  kind: "newer_release",
  checked_at: "2026-12-16T10:05:00Z",
  version: "0.3.1",
  published_at: "2026-12-15T12:00:00Z",
  notes: releaseNotes,
  url: releaseUrl,
};

/** Sets the update check mode as the admin (`PUT /api/instance/settings`, SV-08.1). */
async function setUpdateCheckThroughApi(
  request: APIRequestContext,
  mode: UpdateCheckAnswer["mode"],
): Promise<void> {
  const answer = await request.put("/api/instance/settings", { data: { update_check: mode } });
  expect(answer.status()).toBe(200);
}

/** Answers the page's `GET` and `POST /api/instance/update-check` with the given bodies. */
async function routeUpdateCheck(
  page: Page,
  answers: { read: UpdateCheckAnswer; check?: UpdateCheckAnswer },
): Promise<void> {
  await page.route("**/api/instance/update-check", async (route: Route) => {
    const body =
      route.request().method() === "POST" ? (answers.check ?? answers.read) : answers.read;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

function updatesSection(page: Page) {
  return page.getByRole("region", { name: "Updates" });
}

/** Sets the server up and signs the page's own context in as the admin. */
async function openAsAdmin(page: Page, request: APIRequestContext): Promise<void> {
  await setUpThroughApi(request);
  await signInPage(page, admin);
}

test("SV-08.1 a new instance has the update check off and the admin picks daily", async ({
  page,
  request,
}) => {
  await openAsAdmin(page, request);
  await openInstanceSettings(page);

  await expect(page.getByRole("radio", { name: "Off" })).toBeChecked();
  await page.getByRole("radio", { name: "Daily" }).check();
  const saveAnswer = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/instance/settings") && response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Save" }).click();
  expect((await saveAnswer).status()).toBe(200);
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");

  await page.reload();
  await expect(page.getByRole("radio", { name: "Daily" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Off" })).not.toBeChecked();
  const savedSettings = await request.get("/api/instance/settings");
  expect(await savedSettings.json()).toEqual({
    sign_up_open: false,
    playground_open: true,
    playground_table_cap: null,
    snapshot_expiry: false,
    update_check: "daily",
  });
});

test("SV-08.2 in off mode the Updates section shows only the version and channel", async ({
  page,
  request,
}) => {
  await openAsAdmin(page, request);
  const statusAnswer = await request.get("/api/instance/update-check");
  const status = (await statusAnswer.json()) as UpdateCheckAnswer;
  expect(status.mode).toBe("off");
  expect(status.result).toBeNull();

  await openInstanceSettings(page);
  const section = updatesSection(page);
  await expect(section).toBeVisible();
  await expect(section.getByText(`Version ${status.running_version} (dev)`)).toBeVisible();
  await expect(section.getByRole("button", { name: "Check for updates" })).toHaveCount(0);
  await expect(section.getByText("Update check works on release builds")).toHaveCount(0);
  await expect(section.getByText("You are on the latest version")).toHaveCount(0);
  await expect(section.getByText("Could not check for updates")).toHaveCount(0);
});

test("SV-08.5 a development build says the check works on release builds", async ({
  page,
  request,
}) => {
  await openAsAdmin(page, request);
  await setUpdateCheckThroughApi(request, "manual");

  await openInstanceSettings(page);
  const section = updatesSection(page);
  await expect(section.getByText("Update check works on release builds")).toBeVisible();
  await expect(section.getByRole("button", { name: "Check for updates" })).toHaveCount(0);
});

test("SV-08.6 Check for updates on a stable Docker install offers the release and docker pull", async ({
  page,
  request,
}) => {
  await openAsAdmin(page, request);
  const stableDocker: UpdateCheckAnswer = {
    mode: "manual",
    running_version: "0.3.0",
    channel: "stable",
    install_method: "docker",
    result: null,
  };
  await routeUpdateCheck(page, {
    read: stableDocker,
    check: { ...stableDocker, result: newerReleaseResult },
  });

  await openInstanceSettings(page);
  const section = updatesSection(page);
  await expect(section.getByText("Version 0.3.0 (stable)")).toBeVisible();
  const checkAnswer = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/instance/update-check") &&
      response.request().method() === "POST",
  );
  await section.getByRole("button", { name: "Check for updates" }).click();
  await checkAnswer;

  await expect(section.getByText("Version 0.3.1 is available")).toBeVisible();
  await expect(section.getByText("Published Dec 15, 2026")).toBeVisible();
  // The notes are text: the tag shows as written and no element is made from it.
  await expect(section.getByTestId("release-notes")).toHaveText(releaseNotes);
  await expect(section.getByText("<b>bold</b>", { exact: false })).toBeVisible();
  await expect(section.locator("b")).toHaveCount(0);
  await expect(section.getByRole("link", { name: "Release notes on GitHub" })).toHaveAttribute(
    "href",
    releaseUrl,
  );
  await expect(
    section.getByText("docker pull ghcr.io/shibbirweb/dbtablesketch:latest"),
  ).toBeVisible();
  await expect(section.getByRole("link", { name: "Download the new release" })).toHaveCount(0);
});

test("SV-08.6 a beta Docker install is offered docker pull of the beta tag", async ({
  page,
  request,
}) => {
  await openAsAdmin(page, request);
  await routeUpdateCheck(page, {
    read: {
      mode: "daily",
      running_version: "0.3.0-beta.1",
      channel: "beta",
      install_method: "docker",
      result: { ...newerReleaseResult, version: "0.3.0-beta.2" },
    },
  });

  await openInstanceSettings(page);
  const section = updatesSection(page);
  await expect(section.getByText("Version 0.3.0-beta.2 is available")).toBeVisible();
  await expect(
    section.getByText("docker pull ghcr.io/shibbirweb/dbtablesketch:beta"),
  ).toBeVisible();
  await expect(section.getByText(":latest", { exact: false })).toHaveCount(0);
});

test("SV-08.6 a binary install links to the release's binaries instead of docker pull", async ({
  page,
  request,
}) => {
  await openAsAdmin(page, request);
  await routeUpdateCheck(page, {
    read: {
      mode: "manual",
      running_version: "0.3.0",
      channel: "stable",
      install_method: "binary",
      result: newerReleaseResult,
    },
  });

  await openInstanceSettings(page);
  const section = updatesSection(page);
  await expect(section.getByText("Version 0.3.1 is available")).toBeVisible();
  await expect(section.getByRole("link", { name: "Download the new release" })).toHaveAttribute(
    "href",
    releaseUrl,
  );
  await expect(section.getByText("docker pull", { exact: false })).toHaveCount(0);
});

test("SV-08.6 the Updates section with an offered release passes axe", async ({
  page,
  request,
}) => {
  await openAsAdmin(page, request);
  await routeUpdateCheck(page, {
    read: {
      mode: "manual",
      running_version: "0.3.0",
      channel: "stable",
      install_method: "docker",
      result: newerReleaseResult,
    },
  });

  await openInstanceSettings(page);
  await expect(updatesSection(page).getByText("Version 0.3.1 is available")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
});

test("SV-08.7 a failed check shows could not check with its time", async ({ page, request }) => {
  await openAsAdmin(page, request);
  await routeUpdateCheck(page, {
    read: {
      mode: "manual",
      running_version: "0.3.0",
      channel: "stable",
      install_method: "docker",
      result: { kind: "failed", checked_at: "2026-12-16T10:05:00Z" },
    },
  });

  await openInstanceSettings(page);
  const section = updatesSection(page);
  await expect(section.getByText("Could not check for updates")).toBeVisible();
  await expect(section.getByText(/^Tried Dec 16, 2026, 10:05\sAM$/)).toBeVisible();
  // The admin can still ask again by hand.
  await expect(section.getByRole("button", { name: "Check for updates" })).toBeVisible();
});

test("SV-08.8 a member never sees the Updates section", async ({ page, request, server }) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);

  const readAnswer = await page.request.get("/api/instance/update-check");
  expect(readAnswer.status()).toBe(403);
  expect((await readAnswer.json()).error.code).toBe("forbidden");

  await page.goto("/settings/instance");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("region", { name: "Profile" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Updates" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check for updates" })).toHaveCount(0);
});
