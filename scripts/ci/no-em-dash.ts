// Fails when any tracked text file contains the em-dash character (AGENTS.md writing rule).
//
//     bun scripts/ci/no-em-dash.ts
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Built from its code point so this file never contains the character it looks for (Prettier
// turns a string escape back into the character itself).
export const emDash = String.fromCharCode(0x2014);

// Third-party files kept exactly as downloaded; the writing rule covers our own text.
const vendoredFolders = ["scripts/ci/schemas/"];

/** Whether a tracked path is checked: everything except vendored third-party files. */
export function isChecked(path: string): boolean {
  return !vendoredFolders.some((folder) => path.startsWith(folder));
}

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
  const paths = listed.stdout.split("\0").filter((entry) => entry.length > 0 && isChecked(entry));
  for (const path of paths) {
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
