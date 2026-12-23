import { expect, test, type Locator, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import {
  backButton,
  expectStep,
  expectTablesInStatusBar,
  importButton,
  importDialog,
  nextButton,
  showReview,
  tablesInStatusBar,
} from "./import-dialog-pages";
import {
  answerGithub,
  enterGithubAddress,
  githubAddressField,
  githubFilesHost,
  watchRequestedHosts,
} from "./import-github-pages";

// A schema from GitHub in the import dialog (IM-16): the same steps on the design preview and the
// real editor, each on the online shop (PostgreSQL). The test answers GitHub's addresses itself.

const repositoryAddress = "https://github.com/octocat/shop";
const giftCardsSql = "CREATE TABLE gift_cards (id serial PRIMARY KEY, code varchar(40));";
const giftCardsSchema = `ActiveRecord::Schema[8.1].define(version: 1) do
  create_table "gift_cards" do |t|
    t.string "code"
  end
end
`;
const mysqlDump = "CREATE TABLE `gift_cards` (`id` int NOT NULL AUTO_INCREMENT PRIMARY KEY);";

const problem = (dialog: Locator) => dialog.locator("[data-import-problem]");
const location = (dialog: Locator) => dialog.locator("[data-import-github-location]");
const formatSelect = (dialog: Locator) => dialog.getByRole("combobox", { name: /^Format/ });

async function openImportDialog(page: Page): Promise<Locator> {
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expectStep(dialog, "Source");
  return dialog;
}

for (const side of sides) {
  test.describe(`import from GitHub on the ${side} page`, () => {
    test(`IM-16.1 anything but a GitHub address says so and fetches nothing (${side})`, async ({
      page,
    }) => {
      await answerGithub(page, {});
      await openSample(page, side);
      const requestedHosts = watchRequestedHosts(page);
      const dialog = await openImportDialog(page);
      for (const address of ["octocat/shop", "https://example.com/octocat/shop"]) {
        await enterGithubAddress(dialog, address);
        await expect(problem(dialog)).toHaveText("Enter a GitHub repository or file address");
        await expect(githubAddressField(dialog)).toBeFocused();
        await githubAddressField(dialog).fill("");
        await expect(problem(dialog)).toHaveCount(0);
        await expect(nextButton(dialog)).toBeDisabled();
      }
      await expectStep(dialog, "Source");
      expect([...requestedHosts].filter((host) => host !== new URL(page.url()).host)).toEqual([]);
    });

    test(`IM-16.2 IM-16.3 a repository's only schema file is read and imported, asking no host but GitHub's files (${side})`, async ({
      page,
    }) => {
      await answerGithub(page, { "octocat/shop/HEAD/db/schema.rb": giftCardsSchema });
      const requestedHosts = watchRequestedHosts(page);
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);
      const dialog = await openImportDialog(page);
      await enterGithubAddress(dialog, repositoryAddress);
      await expectStep(dialog, "Options");
      await expect(formatSelect(dialog)).toHaveValue("rails");
      await showReview(dialog);
      await expect(location(dialog)).toHaveText("octocat/shop, default branch: db/schema.rb");
      await importButton(dialog).click();
      await expect(dialog).toBeHidden();
      await expectTablesInStatusBar(page, tablesBefore + 1);
      expect([...requestedHosts].sort()).toEqual(
        [new URL(page.url()).host, githubFilesHost].sort(),
      );
    });

    test(`IM-16.2 IM-14.5 several schema files are listed to pick one, and Back keeps the pick (${side})`, async ({
      page,
    }) => {
      await answerGithub(page, {
        "octocat/shop/12.x/database/schema/mysql-schema.sql": mysqlDump,
        "octocat/shop/12.x/database/schema/pgsql-schema.sql": giftCardsSql,
      });
      await openSample(page, side);
      const dialog = await openImportDialog(page);
      await enterGithubAddress(dialog, `${repositoryAddress}/tree/12.x`);
      const files = dialog.getByRole("group", { name: "2 schema files found. Pick one." });
      await expect(files.getByRole("radio")).toHaveCount(2);
      await expect(files.getByRole("radio").first()).toBeFocused();
      await expect(nextButton(dialog)).toBeDisabled();
      const mysqlFile = files.getByRole("radio", { name: /mysql-schema\.sql/ });
      await page.keyboard.press("Space");
      await expect(mysqlFile).toBeChecked();
      await nextButton(dialog).click();
      await expectStep(dialog, "Options");
      await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveValue("mysql");
      await showReview(dialog);
      await expect(location(dialog)).toHaveText(
        "octocat/shop, branch 12.x: database/schema/mysql-schema.sql",
      );
      await backButton(dialog).click();
      await backButton(dialog).click();
      await expect(githubAddressField(dialog)).toHaveValue(`${repositoryAddress}/tree/12.x`);
      await expect(mysqlFile).toBeChecked();
    });

    test(`IM-16.1 IM-16.4 a file address on a branch with a slash is read as an upload is (${side})`, async ({
      page,
    }) => {
      await answerGithub(page, { "octocat/shop/feat/cards/schema/cards.sql": giftCardsSql });
      await openSample(page, side);
      const dialog = await openImportDialog(page);
      await enterGithubAddress(dialog, `${repositoryAddress}/blob/feat/cards/schema/cards.sql#L1`);
      await expectStep(dialog, "Options");
      await expect(formatSelect(dialog)).toHaveValue("sql");
      await showReview(dialog);
      await expect(location(dialog)).toHaveText(
        "octocat/shop, branch and path feat/cards/schema/cards.sql",
      );
      await expect(dialog.locator("[data-import-counts]")).toContainText("1 table, 2 columns");
    });

    test(`IM-16.4 a file over 10 MB is refused (${side})`, async ({ page }) => {
      await answerGithub(page, {
        "octocat/shop/main/large.sql": "-".repeat(10 * 1024 * 1024 + 1),
      });
      await openSample(page, side);
      const dialog = await openImportDialog(page);
      await enterGithubAddress(dialog, `${repositoryAddress}/blob/main/large.sql`);
      await expect(problem(dialog)).toHaveText("The file is over the 10 MB import limit");
      await expectStep(dialog, "Source");
    });

    test(`IM-16.5 what goes wrong has its own message on Source, and Next tries again (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await openImportDialog(page);
      await answerGithub(page, {});
      await enterGithubAddress(dialog, repositoryAddress);
      for (const path of [
        "db/schema.rb",
        "db/structure.sql",
        "database/schema/mysql-schema.sql",
        "database/schema/pgsql-schema.sql",
      ]) {
        await expect(problem(dialog)).toContainText(path);
      }
      await expect(githubAddressField(dialog)).toBeFocused();

      await enterGithubAddress(dialog, `${repositoryAddress}/blob/main/cards.sql`);
      await expect(problem(dialog)).toContainText("GitHub has no such file.");
      await answerGithub(page, {}, { otherStatus: 429 });
      await nextButton(dialog).click();
      await expect(problem(dialog)).toContainText("GitHub refused the request");
      await page.unrouteAll();
      await page.route(`https://${githubFilesHost}/**`, (route) =>
        route.abort("internetdisconnected"),
      );
      await nextButton(dialog).click();
      await expect(problem(dialog)).toContainText("GitHub could not be reached.");
      await expectStep(dialog, "Source");

      await answerGithub(page, { "octocat/shop/main/cards.sql": giftCardsSql });
      await nextButton(dialog).click();
      await expectStep(dialog, "Options");
    });
  });
}
