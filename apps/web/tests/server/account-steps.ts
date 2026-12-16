// Shared steps of the setup and sign-in page tests. Passwords and tokens are built at run time,
// never written as one literal (decision D8 of the server-accounts plan).
import type { APIRequestContext, Page } from "@playwright/test";

import { expect } from "./server-fixture";

/** The admin every test sets up; a fresh server each test, so the email never collides. */
export const admin = {
  name: "Ada Admin",
  email: "ada@example.com",
  password: "correct horse ".repeat(2),
};

/**
 * Sets the server up through the API with `request`, whose cookies are its own: the page's
 * browser context stays signed out.
 */
export async function setUpThroughApi(request: APIRequestContext): Promise<void> {
  const answer = await request.post("/api/setup", {
    data: { name: admin.name, email: admin.email, password: admin.password },
  });
  expect(answer.status()).toBe(201);
}

/**
 * Opens or closes sign-up as the admin (`PUT /api/instance/settings`, SV-05.5) with `request`,
 * which holds the admin's cookie after `setUpThroughApi`.
 */
export async function openSignUpThroughApi(
  request: APIRequestContext,
  isSignUpOpen: boolean,
): Promise<void> {
  const answer = await request.put("/api/instance/settings", {
    data: { sign_up_open: isSignUpOpen },
  });
  expect(answer.status()).toBe(200);
}

/** The signed-in user of the page's browser context, through `GET /api/auth/session`. */
export async function signedInUser(page: Page): Promise<{ email: string; role: string } | null> {
  const answer = await page.request.get("/api/auth/session");
  if (answer.status() === 401) {
    return null;
  }
  expect(answer.status()).toBe(200);
  const body = (await answer.json()) as { user: { email: string; role: string } };
  return body.user;
}

/** The member a settings test signs up; the password is built at run time (decision D8). */
export const member = {
  name: "Bea Member",
  email: "bea@example.com",
  password: "battery staple ".repeat(2),
};

/** Signs the page's own browser context in, so its cookie is the browser's. */
export async function signInPage(
  page: Page,
  account: { email: string; password: string },
): Promise<void> {
  const answer = await page.request.post("/api/auth/sign-in", {
    data: { email: account.email, password: account.password },
  });
  expect(answer.status()).toBe(200);
}

/** Signs the member up with the page's own context (sign-up must be open), which signs them in. */
export async function signUpMemberInPage(page: Page): Promise<void> {
  const answer = await page.request.post("/api/auth/sign-up", { data: member });
  expect(answer.status()).toBe(201);
}

/** Opens /settings/instance and waits until the admin's settings show. */
export async function openInstanceSettings(page: Page): Promise<void> {
  const settingsAnswer = page.waitForResponse("**/api/instance/settings");
  await page.goto("/settings/instance");
  await settingsAnswer;
  await expect(page.getByRole("switch", { name: "Public sign-up" })).toBeVisible();
}
