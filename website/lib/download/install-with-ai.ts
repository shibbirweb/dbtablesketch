// The Install with AI prompt (WS-05.2, WS-07.7, 07-site.md Install with AI): one copyable prompt
// that lets an AI coding agent self-host the shown release for the visitor. The one source of its
// text: `/download/`, the getting started page and `/llms-full.txt` all read it. Every command in
// it comes from `download-commands.ts`, so it lists only commands the Download page shows. Pure
// logic.
import {
  checksumCommand,
  checksumExplanation,
  dockerRunCommand,
  extractAndStartCommands,
  osGroups,
  serverAddress,
} from "./download-commands";
import type { ShownRelease } from "./shown-release";

/** Marks a command line in the prompt; the agent runs the line without it. */
export const commandPrefix = "$ ";

/** The address that answers 200 once the server is up (the image's health check uses it). */
export const healthCheckAddress = `${serverAddress}/api/health`;

function commandLines(commands: string[], indent: string): string[] {
  return commands.map((command) => `${indent}${commandPrefix}${command}`);
}

/** WS-05.2: the prompt for the shown release, as plain text. */
export function installWithAiPrompt(release: ShownRelease): string {
  const groups = osGroups(release.archives);
  const binarySections = groups.flatMap((group) => [
    "",
    `${group.label}:`,
    ...group.archives.map((archive) => `  ${archive.architecture}: ${archive.downloadUrl}`),
    "  Check the download:",
    ...commandLines([checksumCommand(group.os, group.archives[0]?.file_name ?? "")], "    "),
    `  ${checksumExplanation(group.os)}`,
    ...group.archives.flatMap((archive) => [
      `  Unpack and start ${archive.architecture}:`,
      ...commandLines(extractAndStartCommands(archive), "    "),
    ]),
  ]);

  return [
    `Install DBTableSketch ${release.version} on this computer for me as a self-hosted server.`,
    "",
    "Follow these steps, and change nothing else on this computer:",
    "",
    "1. Check this computer without changing it: its operating system, its CPU architecture, and whether Docker is installed and running.",
    "2. Offer me the two ways to install, Docker or a single binary, and recommend Docker when it runs here. Wait for my choice.",
    "3. Use only the commands below (the lines that start with $, run without the $). Show me each command before you run it and wait for my approval.",
    `4. Start the server, then check that ${healthCheckAddress} answers with status 200.`,
    `5. Tell me to open ${serverAddress}, where setup starts.`,
    "",
    "If a step fails, stop and tell me what happened.",
    "",
    "Docker (the diagrams stay in the dbtablesketch-data volume):",
    ...commandLines([dockerRunCommand(release)], "  "),
    "",
    "Binary: download the archive for this computer's operating system and CPU and SHA256SUMS into a new folder, check the download, then unpack and start it there. The server runs in the foreground until it is stopped, and keeps its data in a data folder where it starts.",
    "",
    `SHA256SUMS: ${release.sha256SumsUrl}`,
    ...binarySections,
    "",
  ].join("\n");
}
