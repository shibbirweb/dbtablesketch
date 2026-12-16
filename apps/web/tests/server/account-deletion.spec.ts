// Delete account on /settings/account (AC-02.1, AC-02.5) of the server build against the real
// binary. Each test starts its own fresh server (server-fixture.ts) and sets it up through the API
// with `request`, whose cookies are the admin's own; the page signs a member up with its own
// context and stores the member's diagrams through `page.request`. Passwords are built at run
// time (decision D8 of the server-accounts plan).
import AxeBuilder from "@axe-core/playwright";
import type { APIRequestContext, Page } from "@playwright/test";

import { admin, openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import { onlineShopText } from "./diagram-steps";
import { expect, test } from "./server-fixture";

const member = {
  name: "Bea Member",
  email: "bea@example.com",
  password: "battery staple ".repeat(2),
};
const wrongPassword = "wrong horse ".repeat(2);

/** Sets the server up, opens sign-up and signs the member up in the page's own context. */
async function signUpMemberInPage(page: Page, request: APIRequestContext) {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const answer = await page.request.post("/api/auth/sign-up", { data: member });
  expect(answer.status()).toBe(201);
}

/** Stores the online shop under new ids as the page's signed-in user. */
async function storeMemberDiagrams(page: Page, diagramCount: number) {
  for (let diagramNumber = 1; diagramNumber <= diagramCount; diagramNumber += 1) {
    const document = JSON.parse(onlineShopText) as { id: string };
    document.id = `member-diagram-${diagramNumber}`;
    const created = await page.request.post("/api/diagrams", {
      data: JSON.stringify(document),
      headers: { "Content-Type": "application/json" },
    });
    expect(created.status()).toBe(201);
  }
}

/** Opens /settings/account and waits until the profile shows the user's email. */
async function openAccountPage(page: Page, email: string) {
  await page.goto("/settings/account");
  await expect(
    page.getByRole("region", { name: "Profile" }).getByLabel("Email", { exact: true }),
  ).toHaveValue(email);
}

function deleteAccountSection(page: Page) {
  return page.getByRole("region", { name: "Delete account" });
}

/** Opens the dialog and waits until it has counted the diagrams. */
async function openDeleteAccountDialog(page: Page) {
  await deleteAccountSection(page).getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("delete-account-warning")).toContainText(
    "This cannot be undone.",
  );
  return dialog;
}

test("AC-02.1 the dialog counts the diagrams and keeps Delete disabled until the email matches", async ({
  page,
  request,
}) => {
  await signUpMemberInPage(page, request);
  await storeMemberDiagrams(page, 3);
  await openAccountPage(page, member.email);

  const dialog = await openDeleteAccountDialog(page);
  await expect(dialog.getByTestId("delete-account-warning")).toHaveText(
    "This deletes your account and your 3 diagrams. This cannot be undone.",
  );
  const deleteButton = dialog.getByRole("button", { name: "Delete account" });
  const passwordInput = dialog.getByLabel("Password", { exact: true });
  const confirmationInput = dialog.getByLabel("Type your email to confirm");
  await expect(deleteButton).toBeDisabled();

  await confirmationInput.fill("someone@example.com");
  await passwordInput.fill(member.password);
  await expect(deleteButton).toBeDisabled();

  await passwordInput.fill("");
  await confirmationInput.fill(member.email);
  await expect(deleteButton).toBeDisabled();

  await passwordInput.fill(member.password);
  await confirmationInput.fill(` ${member.email.toUpperCase()} `);
  await expect(deleteButton).toBeEnabled();

  // Cancel clears the inputs.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const reopenedDialog = await openDeleteAccountDialog(page);
  await expect(reopenedDialog.getByLabel("Password", { exact: true })).toHaveValue("");
  await expect(reopenedDialog.getByLabel("Type your email to confirm")).toHaveValue("");
});

test("AC-02.1 deleting the account ends on /login and the account is gone", async ({
  page,
  request,
}) => {
  await signUpMemberInPage(page, request);
  await storeMemberDiagrams(page, 1);
  await openAccountPage(page, member.email);
  const signedInCookies = await page.context().cookies();

  const dialog = await openDeleteAccountDialog(page);
  await expect(dialog.getByTestId("delete-account-warning")).toHaveText(
    "This deletes your account and your diagram. This cannot be undone.",
  );
  await dialog.getByLabel("Password", { exact: true }).fill(member.password);
  await dialog.getByLabel("Type your email to confirm").fill(member.email);
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(page).toHaveURL(/\/login$/);

  const signIn = await page.request.post("/api/auth/sign-in", {
    data: { email: member.email, password: member.password },
  });
  expect(signIn.status()).toBe(401);
  expect(await signIn.json()).toMatchObject({ error: { code: "invalid_credentials" } });

  // The cookie the browser held before the deletion no longer signs anyone in.
  await page.context().addCookies(signedInCookies);
  const account = await page.request.get("/api/account");
  expect(account.status()).toBe(401);
});

test("AC-02.1 a wrong password shows under the field and deletes nothing", async ({
  page,
  request,
}) => {
  await signUpMemberInPage(page, request);
  await storeMemberDiagrams(page, 2);
  await openAccountPage(page, member.email);

  const dialog = await openDeleteAccountDialog(page);
  const passwordInput = dialog.getByLabel("Password", { exact: true });
  await passwordInput.fill(wrongPassword);
  await dialog.getByLabel("Type your email to confirm").fill(member.email);
  const deleteAnswer = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/account" &&
      response.request().method() === "DELETE",
  );
  await dialog.getByRole("button", { name: "Delete account" }).click();
  expect((await deleteAnswer).status()).toBe(422);

  await expect(passwordInput).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.locator('[data-field-error="delete-account-password"]')).toBeVisible();
  await expect(passwordInput).toBeFocused();
  await expect(page).toHaveURL(/\/settings\/account$/);

  const account = await page.request.get("/api/account");
  expect(account.status()).toBe(200);
  const diagrams = await page.request.get("/api/diagrams");
  expect(((await diagrams.json()) as unknown[]).length).toBe(2);
});

test("AC-02.5 the admin sees why they cannot delete their account", async ({ page }) => {
  await setUpThroughApi(page.request);
  await openAccountPage(page, admin.email);

  await expect(deleteAccountSection(page)).toContainText(
    "The instance admin cannot delete their account.",
  );
  await expect(page.getByRole("button", { name: "Delete account" })).toHaveCount(0);
});

test("AC-02.1 the page with the delete account dialog open has no axe violations", async ({
  page,
  request,
}) => {
  await signUpMemberInPage(page, request);
  await openAccountPage(page, member.email);
  const dialog = await openDeleteAccountDialog(page);
  await expect(dialog.getByTestId("delete-account-warning")).toHaveText(
    "This deletes your account. You have no diagrams. This cannot be undone.",
  );

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
});
