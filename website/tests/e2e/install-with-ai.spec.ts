// The Install with AI prompt (WS-05.2, WS-07.7) on D2's fixture builds: `with-release` shows it on
// /download/ and the getting started page, `without-release` on neither.
import { expect, type Page, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

const gettingStartedPath = `${basePath}/docs/getting-started/`;
const downloadPath = `${basePath}/download/`;

/** The lines of the prompt that are commands, without their `$ ` marker. */
function promptCommands(prompt: string): string[] {
  return prompt
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("$ "))
    .map((line) => line.slice(2));
}

/** Every command line the Download page shows in its Docker and Binaries sections. */
async function downloadPageCommands(page: Page): Promise<string[]> {
  const blocks = await page
    .locator("[data-testid=docker-command] pre code, [data-testid=binaries] pre code")
    .allTextContents();
  return blocks.flatMap((block) => block.split("\n").map((line) => line.trim()));
}

test.describe("Install with AI", () => {
  test(
    "WS-07.7 WS-05.2 the prompt on /download/ and the getting started page is the same text, and every command in it appears on /download/",
    { tag: "@with-release" },
    async ({ page, context }) => {
      await page.goto(gettingStartedPath);
      const gettingStartedSection = page.getByTestId("install-with-ai");
      await expect(
        gettingStartedSection.getByRole("heading", { name: "Install with AI" }),
      ).toBeVisible();
      const gettingStartedPrompt = await gettingStartedSection
        .getByTestId("install-with-ai-prompt")
        .textContent();

      await page.goto(downloadPath);
      const downloadSection = page.getByTestId("install-with-ai");
      await expect(downloadSection.getByRole("heading", { name: "Install with AI" })).toBeVisible();
      const downloadPrompt = await downloadSection
        .getByTestId("install-with-ai-prompt")
        .textContent();

      expect(downloadPrompt).not.toBeNull();
      expect(downloadPrompt).toContain("Install DBTableSketch 0.1.0-beta.1");
      expect(gettingStartedPrompt).toBe(downloadPrompt);

      const pageCommands = await downloadPageCommands(page);
      const commands = promptCommands(downloadPrompt ?? "");
      expect(commands.length).toBeGreaterThan(0);
      for (const command of commands) {
        expect(pageCommands, `the Download page shows ${command}`).toContain(command);
      }

      // The prompt comes after the binaries, and Copy puts exactly its text on the clipboard.
      const isAfterBinaries = await page.evaluate(() => {
        const binaries = document.querySelector('[data-testid="binaries"]');
        const prompt = document.querySelector('[data-testid="install-with-ai"]');
        if (binaries === null || prompt === null) {
          return false;
        }
        return Boolean(binaries.compareDocumentPosition(prompt) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
      expect(isAfterBinaries).toBe(true);
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await downloadSection
        .getByRole("button", { name: "Copy the Install with AI prompt" })
        .click();
      await expect(
        downloadSection.getByRole("button", { name: "Copy the Install with AI prompt" }),
      ).toHaveText("Copied");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(downloadPrompt);
    },
  );

  test(
    "WS-05.2 llms-full.txt carries the same prompt under its heading",
    { tag: "@with-release" },
    async ({ page, request }) => {
      await page.goto(downloadPath);
      const prompt = await page.getByTestId("install-with-ai-prompt").textContent();
      const fullText = await (await request.get(`${basePath}/llms-full.txt`)).text();
      expect(fullText).toContain(
        `## Install with AI\n\n\`\`\`text\n${(prompt ?? "").trimEnd()}\n\`\`\``,
      );
    },
  );

  test(
    "WS-05.2 without a release neither page shows the prompt",
    { tag: "@without-release" },
    async ({ page, request }) => {
      const response = await page.goto(gettingStartedPath);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: "Getting started" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Install with AI" })).toHaveCount(0);
      await expect(page.getByTestId("install-with-ai")).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText("InstallWithAi");

      await page.goto(downloadPath);
      await expect(page.getByTestId("install-with-ai")).toHaveCount(0);

      const fullText = await (await request.get(`${basePath}/llms-full.txt`)).text();
      expect(fullText).not.toContain("Install with AI");
      expect(fullText).not.toContain("InstallWithAi");
    },
  );
});
