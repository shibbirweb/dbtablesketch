// The docs on the server build, against the real binary: the owner's (DC-01.4, DC-06.2), a public
// diagram's (DC-06.1) and the docs embed (DC-06.3, DC-06.4). `page` is the owner's; visitors come in
// browsers of their own.
import { generateDiagram } from "../e2e/canvas-diagrams";
import {
  checkEmbeddedDocs,
  checkSharedDocs,
  chooseDocsInEmbedDialog,
  docsHeading,
} from "../e2e/docs-public-pages";
import { checkSnippetIsCopied, openEmbedDialog } from "../e2e/embed-pages";
import { allowClipboard, shareButton } from "../e2e/manage-access-pages";
import { expectNotShared } from "../e2e/shared-view-pages";
import { admin, openSignUpThroughApi, setUpThroughApi, signUpMemberInPage } from "./account-steps";
import { onlineShopId, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { frameNamed, startEmbeddingSite } from "./embedding-site";
import { expect, test } from "./server-fixture";
import {
  checkEveryMilliseconds,
  openVisitorPage,
  recordApiRequests,
  saveWithGiftCards,
  setPageVisibility,
  setVisibility,
  shareOnlineShop,
} from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const ownDocs = `/d/${onlineShopId}/docs`;

test("DC-06.1 a public diagram's docs open signed out, and lead only to the shared view", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/s/${shareId}`);
  await checkSharedDocs(visitor, { sharedView: `/s/${shareId}`, docs: `/s/${shareId}/docs` });

  // Opened at a table's page they ask for the shared diagram alone, and never name the owner.
  const docsVisitor = await openVisitorPage(browser, server.origin);
  const sent = recordApiRequests(docsVisitor);
  await docsVisitor.goto(`/s/${shareId}/docs/users#column-email`);
  await expect(docsVisitor.locator("[data-docs-linked]")).toHaveAttribute("id", "column-email");
  const allowed = [`GET /api/shared/${shareId}`, "GET /api/instance/public"];
  expect(sent.filter((request) => !allowed.includes(request))).toEqual([]);
  const text = await docsVisitor.locator("body").innerText();
  expect(text).not.toContain(admin.email);
  expect(text).not.toContain(admin.name);
});

test("DC-06.1 the shared docs show a save without a reload, and end with the sharing", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.clock.install();
  await visitor.goto(`/s/${shareId}/docs/orders`);
  await expect(docsHeading(visitor.mainFrame(), "orders")).toBeVisible();
  await saveWithGiftCards(page.request);
  await expect(visitor.locator('[id="column-gift_code"]')).toHaveCount(0);
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expect(visitor.locator('[id="column-gift_code"]')).toHaveCount(1);
  await expect(docsHeading(visitor.mainFrame(), "orders")).toBeVisible();

  await setVisibility(page.request, "private");
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expectNotShared(visitor);
  await visitor.goto(`/s/${shareId}/docs`);
  await expectNotShared(visitor);
});

test("DC-01.4 the owner's docs opened on their own show a save made elsewhere", async ({
  page,
}) => {
  await storeOnlineShop(page);
  const docs = await page.context().newPage();
  await docs.clock.install();
  const statuses: number[] = [];
  docs.on("response", (response) => {
    if (new URL(response.url()).pathname === `/api/diagrams/${onlineShopId}`) {
      statuses.push(response.status());
    }
  });
  await docs.goto(`${ownDocs}/orders`);
  await expect(docsHeading(docs.mainFrame(), "orders")).toBeVisible();

  await docs.clock.runFor(checkEveryMilliseconds);
  await expect.poll(() => statuses).toEqual([200, 304]);
  await saveWithGiftCards(page.request);
  await docs.clock.runFor(checkEveryMilliseconds);
  await expect(docs.locator('[id="column-gift_code"]')).toHaveCount(1);
  expect(statuses).toEqual([200, 304, 200]);
});

test("DC-06.2 signed out, a docs link goes to sign in and back to the same place", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  for (const visibility of ["private", "public"] as const) {
    await setVisibility(page.request, visibility);
    const visitor = await openVisitorPage(browser, server.origin);
    await visitor.goto(`${ownDocs}/users#column-email`);
    await expect(visitor).toHaveURL(/\/login\?next=/);
    await visitor.getByLabel("Email").fill(admin.email);
    await visitor.getByLabel("Password").fill(admin.password);
    await visitor.keyboard.press("Enter");
    await expect(visitor).toHaveURL(`${ownDocs}/users#column-email`);
    await expect(visitor.locator("[data-docs-linked]")).toHaveAttribute("id", "column-email");
  }
});

test("DC-06.2 another signed-in user finds no docs, public or private", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await openSignUpThroughApi(page.request, true);
  const member = await openVisitorPage(browser, server.origin);
  await signUpMemberInPage(member);
  for (const visibility of ["private", "public"] as const) {
    await setVisibility(page.request, visibility);
    expect((await member.request.get(`/api/diagrams/${onlineShopId}`)).status()).toBe(404);
    await member.goto(`${ownDocs}/orders`);
    await expect(member.getByTestId("editor-problem")).toHaveText(
      "This diagram is not on this server",
    );
    await expect(member.getByText("Online shop")).toHaveCount(0);
  }
});

test("DC-06.3 SH-03.1 Embed offers Docs, whose HTML shows them on another site", async ({
  page,
  browser,
  server,
}) => {
  await allowClipboard(page);
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  await openOnlineShop(page);
  await openEmbedDialog(page, "Online shop");
  const preview = await chooseDocsInEmbedDialog(page);
  const embedAddress = `${server.origin}/embed/${shareId}/docs`;
  expect(preview.url()).toBe(embedAddress);
  await checkSnippetIsCopied(
    page,
    `<iframe src="${embedAddress}" title="Online shop" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>`,
  );

  const site = await startEmbeddingSite({
    docs: embedAddress,
    shared: `${server.origin}/s/${shareId}/docs`,
    editor: `${server.origin}${ownDocs}`,
  });
  try {
    const visitor = await openVisitorPage(browser, server.origin);
    const sent = recordApiRequests(visitor);
    await visitor.goto(site.origin);
    const frame = await frameNamed(visitor, "docs");
    await checkEmbeddedDocs(visitor, frame, {
      docs: `/embed/${shareId}/docs`,
      inAppDocs: `/s/${shareId}/docs`,
    });
    expect(new Set(sent)).toEqual(new Set([`GET /api/shared/${shareId}`]));
    // The browser shows its own page in place of the docs that are not the embed's.
    for (const name of ["shared", "editor"]) {
      const blocked = await frameNamed(visitor, name);
      await expect.poll(() => blocked.url()).toMatch(/^chrome-error:/);
    }
  } finally {
    await site.close();
  }
});

test("DC-06.4 a private diagram has no docs embed", async ({ page, browser, server }) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  await setVisibility(page.request, "private");
  const visitor = await openVisitorPage(browser, server.origin);
  expect((await visitor.request.get(`/api/shared/${shareId}`)).status()).toBe(404);
  await visitor.goto(`/embed/${shareId}/docs`);
  await expectNotShared(visitor);
  await openOnlineShop(page);
  await shareButton(page).click();
  await expect(page.getByRole("menuitem", { name: "Embed" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("DC-01.4 a save of 2,000 tables redraws the open docs in short steps", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await setUpThroughApi(page.request);
  const { id, text } = generateDiagram(2000);
  const headers = { "Content-Type": "application/json" };
  const created = await page.request.post("/api/diagrams", { data: text, headers });
  expect(created.status()).toBe(201);
  await page.goto(`/d/${id}/docs`);
  await expect(page.locator("[data-docs-table]")).toHaveCount(2000, { timeout: 60_000 });
  await expect(page.locator("[data-docs-undrawn]")).toHaveCount(0);

  await page.evaluate(() => {
    const report = window as typeof window & { longTasks: number[]; longFrames: string[] };
    report.longTasks = [];
    report.longFrames = [];
    // Names the scripts of a long frame, so that a long task tells its cause.
    type Script = {
      duration: number;
      startTime: number;
      invoker: string;
      sourceFunctionName: string;
    };
    new PerformanceObserver((list) => {
      for (const frame of list.getEntries()) {
        const { scripts } = frame as PerformanceEntry & { scripts: Script[] };
        const parts = scripts.map(
          ({ duration, startTime, invoker, sourceFunctionName }) =>
            `${Math.round(duration)} ms from ${Math.round(startTime)} ${invoker} ${sourceFunctionName}`,
        );
        report.longFrames.push(`${Math.round(frame.duration)} ms (${parts.join("; ")})`);
      }
    }).observe({ type: "long-animation-frame" });
    new PerformanceObserver((list) => {
      report.longTasks.push(...list.getEntries().map((entry) => Math.round(entry.duration)));
    }).observe({ entryTypes: ["longtask"] });
  });
  const changed = JSON.parse(text);
  changed.schema.tables[0].comment = "Changed in another tab";
  const saved = await page.request.put(`/api/diagrams/${id}?base_revision=1`, {
    data: JSON.stringify(changed),
    headers,
  });
  expect(saved.status()).toBe(200);
  await setPageVisibility(page, "visible");
  await expect(page.locator("[data-docs-table]").first()).toContainText("Changed in another tab");
  // Tasks are told a moment after they end.
  await page.waitForTimeout(300);
  const { longTasks, longFrames, steps } = await page.evaluate(() => {
    const report = window as typeof window & { longTasks: number[]; longFrames: string[] };
    const steps = performance
      .getEntriesByType("mark")
      .filter(({ name }) => name.startsWith("docs-"))
      .slice(-4)
      .map(({ name, startTime }) => `${name} at ${Math.round(startTime)}`);
    return { longTasks: report.longTasks, longFrames: report.longFrames, steps };
  });
  const summary = `A save of 2,000 tables in the open docs, tasks over 50 ms: ${longTasks.join(", ") || "none"}; long frames: ${longFrames.join(", ") || "none"}; ${steps.join(", ")}`;
  console.log(summary);
  await testInfo.attach("docs-save", { body: summary, contentType: "text/plain" });
  expect(Math.max(0, ...longTasks), summary).toBeLessThanOrEqual(50);
});
