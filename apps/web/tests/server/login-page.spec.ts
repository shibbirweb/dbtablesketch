// The sign-in page (/login) of the server build against the real binary (SV-04.1). Each test
// starts its own fresh server (server-fixture.ts) and sets it up through the API, whose cookies
// are the `request` fixture's own, so the page starts signed out.
import type { Page } from "@playwright/test";

import { admin, setUpThroughApi, signedInUser } from "./account-steps";
import { expect, test } from "./server-fixture";

/** Signs in with the keyboard alone: focus starts on Email, Tab moves on and Enter submits. */
async function signInWithKeyboard(page: Page, password = admin.password) {
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.type(admin.email);
  await page.keyboard.press("Tab");
  await page.keyboard.type(password);
  await page.keyboard.press("Enter");
}

test("SV-04.1 /login signs in and opens the page asked for", async ({ page, request, server }) => {
  await setUpThroughApi(request);

  // A signed-out visit to a page goes to /login with that page in `next` (decision D15).
  await page.goto("/d/some-id");
  await expect(page).toHaveURL(`${server.origin}/login?next=%2Fd%2Fsome-id`);
  await signInWithKeyboard(page);

  await expect(page).toHaveURL(`${server.origin}/d/some-id`);
  expect(await signedInUser(page)).toMatchObject({ email: admin.email });
});

test("SV-04.1 /login?next=/d/some-id opens that page after signing in", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);

  await page.goto("/login?next=/d/some-id");
  await signInWithKeyboard(page);

  await expect(page).toHaveURL(`${server.origin}/d/some-id`);
});

for (const next of ["https://example.com", "//example.com"]) {
  test(`SV-04.1 /login with next=${next} opens / after signing in`, async ({
    page,
    request,
    server,
  }) => {
    await setUpThroughApi(request);

    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await signInWithKeyboard(page);

    await expect(page).toHaveURL(`${server.origin}/`);
    expect(await signedInUser(page)).toMatchObject({ email: admin.email });
  });
}

test("SV-04.1 /login shows the server's message for a wrong password and stays", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);

  await page.goto("/login?next=/d/some-id");
  await signInWithKeyboard(page, `${admin.password}x`);

  await expect(page.getByTestId("form-problem")).toHaveText("Email or password is incorrect.");
  await expect(page.getByLabel("Password")).toBeFocused();
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expect(page).toHaveURL(`${server.origin}/login?next=/d/some-id`);
  expect(await signedInUser(page)).toBeNull();
});
