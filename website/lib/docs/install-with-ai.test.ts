import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  codeBlockLines,
  guideCommands,
  installWithAiPrompt,
  promptCommands,
} from "./install-with-ai";

const wikiFolder = join(import.meta.dir, "..", "..", "..", "docs", "wiki");
const gettingStarted = readFileSync(join(wikiFolder, "getting-started.md"), "utf8");
const guide = readFileSync(
  join(wikiFolder, "self-hosting", "static-mode-on-github-pages.md"),
  "utf8",
);

describe("Install with AI", () => {
  test("WS-05.2 the getting started page has the prompt, and it runs only commands from the guide", () => {
    const prompt = installWithAiPrompt(gettingStarted);
    expect(prompt).toContain("Before each command, show it to me and wait for my approval.");
    const commands = promptCommands(prompt);
    expect(commands.length).toBeGreaterThanOrEqual(7);
    const documentedCommands = new Set(guideCommands(guide));
    expect(commands.filter((command) => !documentedCommands.has(command))).toEqual([]);
  });

  test("reads code blocks nested in list items and commands marked with $", () => {
    const markdown =
      "1. Fork:\n\n   ```sh\n   gh repo fork a/b\n   ```\n\n```text\nRun:\n  $ gh repo fork a/b\n  $ git push --force\n```\n";
    expect(codeBlockLines(markdown, "sh")).toEqual(["gh repo fork a/b"]);
    expect(guideCommands(markdown)).toEqual(["gh repo fork a/b"]);
    expect(promptCommands(codeBlockLines(markdown, "text").join("\n"))).toEqual([
      "gh repo fork a/b",
      "git push --force",
    ]);
  });

  test("a page without the section is an error", () => {
    expect(() => installWithAiPrompt("## Open the app\n\nText.\n")).toThrow(/Install with AI/);
  });
});
