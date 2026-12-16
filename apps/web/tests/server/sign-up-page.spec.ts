// The sign-up page (/sign-up) of the server build against the real binary (AC-01.1, AC-01.4 and
// the page half of SV-05.6). Each test starts its own fresh server (server-fixture.ts) and sets it
// up through the API with `request`, whose cookies are the admin's own, so the page starts
// signed out and the admin can open sign-up beside it.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { admin, openSignUpThroughApi, setUpThroughApi, signedInUser } from "./account-steps";
import { expect, test } from "./server-fixture";

/** The member each test signs up; the password is built at run time (decision D8). */
const member = {
  name: "Bea Member",
  email: "bea@example.com",
  password: "battery staple ".repeat(2),
};

const closedSentence = "Sign-up is closed on this instance. Ask its admin for an account.";

/** Opens a page once the server has said whether sign-up is open, so a missing link is final. */
async function openAfterPublicAnswer(page: Page, path: string): Promise<void> {
  const publicAnswer = page.waitForResponse("**/api/instance/public");
  await page.goto(path);
  await publicAnswer;
}

/** Fills the sign-up form with the keyboard alone: focus starts on Name, Enter submits. */
async function signUpWithKeyboard(page: Page, details: typeof member): Promise<void> {
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.keyboard.type(details.name);
  await page.keyboard.press("Tab");
  await page.keyboard.type(details.email);
  await page.keyboard.press("Tab");
  await page.keyboard.type(details.password);
  await page.keyboard.press("Enter");
}

async function expectNoAxeViolations(page: Page, where: string): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, `${where}: ${JSON.stringify(results.violations, null, 2)}`).toEqual(
    [],
  );
}

test("AC-01.1 /sign-up creates a member, signs them in and opens the start page", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);

  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  await signUpWithKeyboard(page, member);

  await expect(page).toHaveURL(`${server.origin}/`);
  expect(await signedInUser(page)).toMatchObject({ email: member.email, role: "member" });
});

test("AC-01.4 a signed-in visitor to /login or /sign-up is sent to the start page", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  // The page's own context signs in, so its cookie is the browser's.
  const signIn = await page.request.post("/api/auth/sign-in", {
    data: { email: admin.email, password: admin.password },
  });
  expect(signIn.status()).toBe(200);

  await page.goto("/login");
  await expect(page).toHaveURL(`${server.origin}/`);
  await page.goto("/sign-up");
  await expect(page).toHaveURL(`${server.origin}/`);
});

test("AC-01.4 /sign-up opens without a session", async ({ page, request, server }) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);

  await page.goto("/sign-up");

  await expect(page.getByLabel("Name")).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}/sign-up`);
  expect(await signedInUser(page)).toBeNull();
});

test("SV-05.6 while sign-up is closed /login has no link and /sign-up says it is closed", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);

  await openAfterPublicAnswer(page, "/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create an account" })).toHaveCount(0);

  await openAfterPublicAnswer(page, "/sign-up");
  await expect(page.getByTestId("sign-up-closed")).toHaveText(closedSentence);
  await expect(page.getByLabel("Name")).toHaveCount(0);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page).toHaveURL(`${server.origin}/login`);
});

test("SV-05.6 once the admin opens sign-up /login links to /sign-up", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);

  await page.goto("/login");
  await page.getByRole("link", { name: "Create an account" }).click();

  await expect(page).toHaveURL(`${server.origin}/sign-up`);
  await expect(page.getByLabel("Name")).toBeVisible();
});

test("SV-05.6 sign-up closed after the page loaded shows the closed sentence", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await page.goto("/sign-up");
  await expect(page.getByLabel("Name")).toBeVisible();

  await openSignUpThroughApi(request, false);
  await signUpWithKeyboard(page, member);

  await expect(page.getByTestId("sign-up-closed")).toHaveText(closedSentence);
  expect(await signedInUser(page)).toBeNull();
});

test("AC-01.3 /sign-up shows a taken email under the email field", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);

  await page.goto("/sign-up");
  await signUpWithKeyboard(page, { ...member, email: ` ${admin.email.toUpperCase()} ` });

  await expect(page.locator('[data-field-error="email"]')).toHaveText(
    "An account with this email already exists.",
  );
  await expect(page.getByLabel("Email")).toBeFocused();
  await expect(page).toHaveURL(`${server.origin}/sign-up`);
  expect(await signedInUser(page)).toBeNull();
});

test("AC-01.2 /sign-up shows each refused field's error under it", async ({ page, request }) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);

  await page.goto("/sign-up");
  await expect(page.getByLabel("Name")).toBeVisible();
  await page.getByLabel("Email").fill("not an email");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.locator('[data-field-error="name"]')).toHaveText("Enter a name.");
  await expect(page.locator('[data-field-error="email"]')).toHaveText(
    "Enter an email address like name@example.com.",
  );
  await expect(page.locator('[data-field-error="password"]')).toHaveText(
    "Use 12 to 128 characters.",
  );
  await expect(page.getByLabel("Name")).toBeFocused();
  expect(await signedInUser(page)).toBeNull();
});

test("SV-05.6 axe finds no violations on /sign-up open and closed", async ({ page, request }) => {
  await setUpThroughApi(request);

  await openAfterPublicAnswer(page, "/sign-up");
  await expect(page.getByTestId("sign-up-closed")).toBeVisible();
  await expectNoAxeViolations(page, "/sign-up closed");

  await openSignUpThroughApi(request, true);
  await page.goto("/sign-up");
  await expect(page.getByLabel("Name")).toBeVisible();
  await expectNoAxeViolations(page, "/sign-up open");
});
