// The first-run setup page (/setup) of the server build against the real binary (SV-03.2, and the
// page halves of SV-03.4 and SV-03.6). Each test starts its own fresh server (server-fixture.ts).
import { admin, setUpThroughApi, signedInUser } from "./account-steps";
import { expect, test } from "./server-fixture";

test("SV-03.2 the setup page creates the admin, signs them in and opens the start page", async ({
  page,
  server,
}) => {
  await page.goto("/setup");
  await expect(page.getByRole("heading", { name: "Set up this server" })).toBeVisible();
  // Keyboard alone: focus starts on the first field and Enter submits.
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.keyboard.type(admin.name);
  await page.keyboard.press("Tab");
  await page.keyboard.type(admin.email);
  await page.keyboard.press("Tab");
  await page.keyboard.type(admin.password);
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(`${server.origin}/`);
  expect(await signedInUser(page)).toMatchObject({ email: admin.email, role: "admin" });
});

test("SV-03.2 the setup page shows each refused field's error under it", async ({
  page,
  request,
}) => {
  await page.goto("/setup");
  await page.getByLabel("Email").fill("not an email");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create admin account" }).click();

  await expect(page.locator('[data-field-error="name"]')).toHaveText("Enter a name.");
  await expect(page.locator('[data-field-error="email"]')).toHaveText(
    "Enter an email address like name@example.com.",
  );
  await expect(page.locator('[data-field-error="password"]')).toHaveText(
    "Use 12 to 128 characters.",
  );
  await expect(page.getByLabel("Name")).toBeFocused();
  await expect(page).toHaveURL(/\/setup$/);
  // Nothing was created: setup is still open.
  expect((await request.get("/api/setup")).status()).toBe(200);
});

test("SV-03.4 once set up, /setup leads to /login, or to / when signed in", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);

  await page.goto("/setup");
  await expect(page).toHaveURL(`${server.origin}/login`);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  const signIn = await page.request.post("/api/auth/sign-in", {
    data: { email: admin.email, password: admin.password },
  });
  expect(signIn.status()).toBe(200);
  await page.goto("/setup");
  await expect(page).toHaveURL(`${server.origin}/`);
});

test("SV-03.4 a setup page left open goes to /login once the server is set up", async ({
  page,
  request,
  server,
}) => {
  await page.goto("/setup");
  await expect(page.getByLabel("Name")).toBeFocused();
  // Someone else finishes setup while this page is open.
  await setUpThroughApi(request);

  await page.getByLabel("Name").fill("Second Admin");
  await page.getByLabel("Email").fill("second@example.com");
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Create admin account" }).click();

  await expect(page).toHaveURL(`${server.origin}/login`);
  expect(await signedInUser(page)).toBeNull();
});

test("SV-03.6 without a setup token the setup page does not ask for one", async ({ page }) => {
  const statusAnswer = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/setup",
  );
  await page.goto("/setup");
  expect(await (await statusAnswer).json()).toEqual({ token_required: false });
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByLabel("Setup token")).toHaveCount(0);
});

test.describe("with a setup token", () => {
  const setupToken = "setup-token-".repeat(2);
  test.use({ serverSettings: { DBTABLESKETCH_SETUP_TOKEN: setupToken } });

  test("SV-03.6 with a setup token the setup page asks for it and refuses a wrong one", async ({
    page,
    request,
    server,
  }) => {
    await page.goto("/setup");
    const tokenField = page.getByLabel("Setup token");
    await expect(tokenField).toBeVisible();

    await page.getByLabel("Name").fill(admin.name);
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(admin.password);
    await tokenField.fill(`${setupToken}-wrong`);
    await page.getByRole("button", { name: "Create admin account" }).click();

    await expect(page.locator('[data-field-error="setup_token"]')).toHaveText(
      "The setup token is missing or wrong.",
    );
    await expect(tokenField).toBeFocused();
    // No user was created: setup is still open and nobody is signed in.
    expect(await (await request.get("/api/setup")).json()).toEqual({ token_required: true });
    expect(await signedInUser(page)).toBeNull();

    await tokenField.fill(setupToken);
    await tokenField.press("Enter");
    await expect(page).toHaveURL(`${server.origin}/`);
    expect(await signedInUser(page)).toMatchObject({ email: admin.email, role: "admin" });
  });
});
