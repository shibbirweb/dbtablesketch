import { describe, expect, test } from "bun:test";
import { join } from "node:path";

import { fixtureReleaseSource, readShownRelease } from "../../scripts/fetch-shown-release";
import {
  checksumChecks,
  dockerRunCommand,
  extractAndStartCommands,
  osGroups,
  serverAddress,
} from "./download-commands";
import { commandPrefix, healthCheckAddress, installWithAiPrompt } from "./install-with-ai";
import type { ShownRelease } from "./shown-release";

const fixtureFolder = join(import.meta.dir, "..", "..", "scripts", "fixtures", "releases");

async function betaRelease(): Promise<ShownRelease> {
  const result = await readShownRelease(
    fixtureReleaseSource(join(fixtureFolder, "beta-with-manifest.json")),
  );
  if (!("shownRelease" in result) || result.shownRelease === null) {
    throw new Error("The beta fixture has no shown release");
  }
  return result.shownRelease;
}

/** Every command the Download page shows for a release, from `download-commands.ts`. */
function downloadPageCommands(release: ShownRelease): string[] {
  const groups = osGroups(release.archives);
  return [
    dockerRunCommand(release),
    ...release.archives.flatMap((archive) => extractAndStartCommands(archive)),
    ...checksumChecks(groups).map((check) => check.command),
  ];
}

/** The prompt's command lines, without their `$ ` marker. */
function promptCommands(prompt: string): string[] {
  return prompt
    .split("\n")
    .map((line) => line.trimStart())
    .filter((line) => line.startsWith(commandPrefix))
    .map((line) => line.slice(commandPrefix.length));
}

describe("Install with AI prompt", () => {
  test("WS-05.2 every command in the prompt is one the Download page shows, and every one is there", async () => {
    const release = await betaRelease();
    const prompt = installWithAiPrompt(release);
    const pageCommands = downloadPageCommands(release);

    const commands = promptCommands(prompt);
    expect(commands.length).toBeGreaterThan(0);
    for (const command of commands) {
      expect(pageCommands).toContain(command);
    }
    expect(new Set(commands)).toEqual(new Set(pageCommands));
  });

  test("WS-05.2 the prompt checks the computer, offers Docker or a binary, waits for approval and reports the address", async () => {
    const release = await betaRelease();
    const prompt = installWithAiPrompt(release);
    expect(prompt).toContain(`Install DBTableSketch ${release.version}`);
    expect(prompt).toContain("whether Docker is installed and running");
    expect(prompt).toContain("recommend Docker when it runs here");
    expect(prompt).toContain("Show me each command before you run it and wait for my approval");
    expect(prompt).toContain("change nothing else");
    expect(prompt).toContain(`check that ${healthCheckAddress} answers with status 200`);
    expect(prompt).toContain(`Tell me to open ${serverAddress}`);
    expect(healthCheckAddress).toBe("http://localhost:8080/api/health");
    for (const archive of release.archives) {
      expect(prompt).toContain(archive.downloadUrl);
    }
    expect(prompt).toContain(release.sha256SumsUrl);
  });

  test("WS-05.2 the prompt is plain text with no em-dash", async () => {
    const prompt = installWithAiPrompt(await betaRelease());
    expect(prompt).not.toContain("\u2014");
    expect(prompt).not.toContain("```");
  });
});
