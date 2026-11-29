// Fails when any tracked text file contains the em-dash character (AGENTS.md writing rule).
//
//     bun scripts/ci/no-em-dash.ts
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Written as an escape so this file does not contain the character it looks for.
const emDash = "—";

/** `path:line` for every line of the text that contains an em-dash. */
export function emDashLines(path: string, text: string): string[] {
  return text
    .split("\n")
    .flatMap((line, index) => (line.includes(emDash) ? [`${path}:${index + 1}`] : []));
}

function isBinary(bytes: Buffer): boolean {
  return bytes.subarray(0, 8000).includes(0);
}

if (import.meta.main) {
  const listed = spawnSync("git", ["ls-files", "-z"], { encoding: "utf8" });
  if (listed.status !== 0) {
    throw new Error(`git ls-files failed: ${listed.stderr}`);
  }
  const found: string[] = [];
  for (const path of listed.stdout.split("\0").filter((entry) => entry.length > 0)) {
    const bytes = readFileSync(path);
    if (!isBinary(bytes)) {
      found.push(...emDashLines(path, bytes.toString("utf8")));
    }
  }
  if (found.length > 0) {
    console.error(`Em-dash characters found:\n${found.join("\n")}`);
    process.exit(1);
  }
  console.log("No em-dash characters in tracked files.");
}
