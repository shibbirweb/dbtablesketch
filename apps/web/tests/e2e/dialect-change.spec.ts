// Switching the diagram's dialect from the status bar, the same steps on the design preview and
// on the real editor (CV-19): types map to the other dialect's nearest ones with known default
// functions, enums move between named enums and values on the column, as one undo step
// (DB-14.1); every column without an exact match is listed in the Issues panel with its old and
// new type while the diagram stays in that dialect (DB-14.2). The online shop is PostgreSQL, the
// blog MySQL.
import { expect, test, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const canvasRow = (page: Page, tableId: string, columnId: string) =>
  card(page, tableId).locator(`[data-column-row="${columnId}"]`);

const canvasType = (page: Page, tableId: string, columnId: string) =>
  canvasRow(page, tableId, columnId).getByTestId("column-type");

const dialectMenuButton = (page: Page, dialectName: string) =>
  page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });

const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

const issueAbout = (page: Page, message: string) =>
  issuesPanel(page).locator("li", { hasText: message });

/** Picks the other dialect from the status bar's menu. */
async function switchDialect(page: Page, fromName: string, toName: string) {
  await dialectMenuButton(page, fromName).click();
  await page.getByRole("menuitemradio", { name: toName }).click();
  await expect(dialectMenuButton(page, toName)).toBeVisible();
}

/** Opens the Issues panel when it is closed. */
async function openIssuesPanel(page: Page) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();
}

/** Types a column's type in the Tables list and leaves the field, which keeps the text. */
async function typeColumnType(page: Page, columnId: string, typeText: string) {
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await typeField.fill(typeText);
  await typeField.press("Tab");
}

/** Undoes (or redoes) the last change with the keyboard, from outside any field. */
async function pressHistoryKey(page: Page, key: "ControlOrMeta+z" | "ControlOrMeta+Shift+z") {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(key);
}

for (const side of sides) {
  test.describe(`dialect change on the ${side} page`, () => {
    test(`DB-14.1 PostgreSQL to MySQL maps the types and now() and copies named enum values into the columns, as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expect(canvasType(page, "users", "users.id")).toHaveText("uuid");
      const occurredAt = canvasRow(page, "audit_events", "audit_events.occurred_at");
      await expect(occurredAt.locator("[data-default-value]")).toHaveAttribute(
        "title",
        "Default now()",
      );

      await switchDialect(page, "PostgreSQL", "MySQL");
      await expect(canvasType(page, "users", "users.id")).toHaveText("char(36)");
      await expect(canvasType(page, "users", "users.created_at")).toHaveText("datetime");
      await expect(canvasType(page, "orders", "orders.total_cents")).toHaveText("int");
      await expect(canvasType(page, "audit_events", "audit_events.ip_address")).toHaveText(
        "varchar(45)?",
      );
      await expect(occurredAt.locator("[data-default-value]")).toHaveAttribute(
        "title",
        "Default CURRENT_TIMESTAMP",
      );
      // The payment_method enum's values are now the column's own.
      const method = canvasType(page, "payments", "payments.method");
      await expect(method).toHaveText("enum('card','bank_transfer','wallet')");
      await expect(method).toHaveAttribute("title", "enum: card, bank_transfer, wallet");

      // One undo step takes the whole switch back.
      await pressHistoryKey(page, "ControlOrMeta+z");
      await expect(dialectMenuButton(page, "PostgreSQL")).toBeVisible();
      await expect(canvasType(page, "users", "users.id")).toHaveText("uuid");
      await expect(canvasType(page, "orders", "orders.total_cents")).toHaveText("integer");
      await expect(occurredAt.locator("[data-default-value]")).toHaveAttribute(
        "title",
        "Default now()",
      );
      await expect(method).toHaveText("payment_method");
      await expect(method).toHaveAttribute("title", "payment_method: card, bank_transfer, wallet");
    });

    test(`DB-14.1 MySQL to PostgreSQL makes each column's enum values a named enum of its own and CURRENT_TIMESTAMP now(), and back to MySQL copies them again (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      const role = canvasType(page, "users", "users.role");
      await expect(role).toHaveText("enum('reader','author','editor','admin')");
      const createdAt = canvasRow(page, "users", "users.created_at");
      await expect(createdAt.locator("[data-default-value]")).toHaveAttribute(
        "title",
        "Default CURRENT_TIMESTAMP",
      );

      await switchDialect(page, "MySQL", "PostgreSQL");
      await expect(role).toHaveText("users_role");
      await expect(role).toHaveAttribute("title", "users_role: reader, author, editor, admin");
      await expect(canvasType(page, "users", "users.id")).toHaveText("integer");
      await expect(canvasType(page, "users", "users.is_active")).toHaveText("boolean");
      await expect(canvasType(page, "users", "users.created_at")).toHaveText("timestamptz");
      await expect(createdAt.locator("[data-default-value]")).toHaveAttribute(
        "title",
        "Default now()",
      );

      await switchDialect(page, "PostgreSQL", "MySQL");
      await expect(role).toHaveText("enum('reader','author','editor','admin')");
      await expect(canvasType(page, "users", "users.id")).toHaveText(/^int\s+unsigned$/);
      await expect(createdAt.locator("[data-default-value]")).toHaveAttribute(
        "title",
        "Default CURRENT_TIMESTAMP",
      );

      // Each switch is one undo step: undo goes back to PostgreSQL, then to the blog as it was.
      await pressHistoryKey(page, "ControlOrMeta+z");
      await expect(dialectMenuButton(page, "PostgreSQL")).toBeVisible();
      await expect(role).toHaveText("users_role");
      await pressHistoryKey(page, "ControlOrMeta+z");
      await expect(dialectMenuButton(page, "MySQL")).toBeVisible();
      await expect(canvasType(page, "users", "users.is_active")).toHaveText("tinyint(1)");
    });

    test(`DB-14.1 MySQL integer display widths and bit, binary and varbinary sizes are dropped on PostgreSQL (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await canvasRow(page, "author_profiles", "author_profiles.bio").dblclick();
      await typeColumnType(page, "author_profiles.user_id", "int(11)");
      await typeColumnType(page, "author_profiles.bio", "bit(1)");
      await typeColumnType(page, "author_profiles.website", "binary(16)");
      await typeColumnType(page, "author_profiles.social_links", "varbinary(255)");
      await expect(canvasType(page, "author_profiles", "author_profiles.bio")).toHaveText(
        "bit(1)?",
      );

      await switchDialect(page, "MySQL", "PostgreSQL");
      await expect(canvasType(page, "author_profiles", "author_profiles.user_id")).toHaveText(
        "integer",
      );
      await expect(canvasType(page, "author_profiles", "author_profiles.bio")).toHaveText(
        "boolean?",
      );
      await expect(canvasType(page, "author_profiles", "author_profiles.website")).toHaveText(
        "bytea?",
      );
      await expect(canvasType(page, "author_profiles", "author_profiles.social_links")).toHaveText(
        "bytea?",
      );
      await openIssuesPanel(page);
      await expect(
        issueAbout(
          page,
          "author_profiles.bio changed from bit(1) to boolean, the nearest PostgreSQL type",
        ),
      ).toHaveCount(1);
      await expect(
        issueAbout(
          page,
          "author_profiles.social_links changed from varbinary(255) to bytea, the nearest PostgreSQL type",
        ),
      ).toHaveCount(1);
      // int(11) is integer exactly: it is not listed.
      await expect(issueAbout(page, "author_profiles.user_id")).toHaveCount(0);
    });

    test(`DB-14.2 after a switch to MySQL every column without an exact match is listed with its old and new type, gone after undo and back after redo (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openIssuesPanel(page);
      await expect(issueAbout(page, "the nearest")).toHaveCount(0);

      await switchDialect(page, "PostgreSQL", "MySQL");
      const usersId = issueAbout(
        page,
        "users.id changed from uuid to char(36), the nearest MySQL type",
      );
      await expect(usersId).toHaveCount(1);
      await expect(usersId.getByRole("button", { name: "Show on canvas: users" })).toBeVisible();
      await expect(
        issueAbout(
          page,
          "users.created_at changed from timestamptz to datetime, the nearest MySQL type",
        ),
      ).toHaveCount(1);
      await expect(
        issueAbout(
          page,
          "audit_events.ip_address changed from inet to varchar(45), the nearest MySQL type",
        ),
      ).toHaveCount(1);
      // 40 columns of the online shop have no exact match in MySQL (uuid, timestamptz, inet).
      await expect(issueAbout(page, "the nearest MySQL type")).toHaveCount(40);
      // An exact match (integer to int) is not listed.
      await expect(issueAbout(page, "orders.total_cents")).toHaveCount(0);

      await pressHistoryKey(page, "ControlOrMeta+z");
      await expect(dialectMenuButton(page, "PostgreSQL")).toBeVisible();
      await expect(issueAbout(page, "the nearest")).toHaveCount(0);

      await pressHistoryKey(page, "ControlOrMeta+Shift+z");
      await expect(dialectMenuButton(page, "MySQL")).toBeVisible();
      await expect(issueAbout(page, "the nearest MySQL type")).toHaveCount(40);
    });

    test(`DB-14.2 after a switch to PostgreSQL tinyint(1), datetime and a set column are listed with their old and new type (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await openIssuesPanel(page);
      await switchDialect(page, "MySQL", "PostgreSQL");
      for (const message of [
        "users.is_active changed from tinyint(1) to boolean, the nearest PostgreSQL type",
        "users.created_at changed from datetime to timestamptz, the nearest PostgreSQL type",
        "posts.flags changed from set to posts_flags, the nearest PostgreSQL type",
      ]) {
        await expect(issueAbout(page, message)).toHaveCount(1);
      }
      await expect(issueAbout(page, "the nearest PostgreSQL type")).toHaveCount(10);
      // An enum column becomes a named enum exactly: it is not listed.
      await expect(issueAbout(page, "users.role")).toHaveCount(0);

      await pressHistoryKey(page, "ControlOrMeta+z");
      await expect(issueAbout(page, "the nearest")).toHaveCount(0);
    });
  });
}
