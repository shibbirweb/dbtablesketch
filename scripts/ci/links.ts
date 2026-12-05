// Checks that relative links in tracked Markdown files point to files that exist, and that
// `#anchor` links point to a heading in the target file. Web links are not fetched.
//
//     bun scripts/ci/links.ts
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

/** Heading anchors the way GitHub makes them, with `-1`, `-2` for repeated headings. */
export function headingAnchors(markdown: string): Set<string> {
  const anchors = new Set<string>();
  const counts = new Map<string, number>();
  for (const line of withoutCode(markdown).split("\n")) {
    const heading = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)?.[1];
    if (heading === undefined) {
      continue;
    }
    const base = heading
      .toLowerCase()
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .replace(/ /g, "-");
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    anchors.add(seen === 0 ? base : `${base}-${seen}`);
  }
  return anchors;
}

/** The Markdown with fenced code blocks and inline code removed. */
function withoutCode(markdown: string): string {
  return markdown.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").replace(/`[^`\n]*`/g, "");
}

/** Link targets in the Markdown: `[text](target)`, without titles. */
export function linkTargets(markdown: string): string[] {
  const targets: string[] = [];
  for (const [, target] of withoutCode(markdown).matchAll(
    /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g,
  )) {
    if (target) {
      targets.push(target);
    }
  }
  return targets;
}

export type FileReader = (path: string) => string | null;

/** Problems with the relative links of one Markdown file. */
export function brokenLinks(path: string, markdown: string, read: FileReader): string[] {
  const problems: string[] = [];
  for (const target of linkTargets(markdown)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) {
      continue; // https:, mailto: and other schemes are not checked here.
    }
    const [filePart = "", anchor] = target.split("#", 2);
    const targetPath = filePart === "" ? path : normalize(join(dirname(path), decodeURI(filePart)));
    const content = read(targetPath);
    if (content === null) {
      problems.push(`${path}: ${target} (no such file)`);
      continue;
    }
    if (anchor && targetPath.endsWith(".md") && !headingAnchors(content).has(anchor)) {
      problems.push(`${path}: ${target} (no heading for #${anchor})`);
    }
  }
  return problems;
}

function readFromDisk(path: string): string | null {
  if (!existsSync(path)) {
    return null;
  }
  return statSync(path).isDirectory() ? "" : readFileSync(path, "utf8");
}

if (import.meta.main) {
  // The vendored split-plan-skill links to files its installer does not copy (AGENTS.md).
  const listed = spawnSync("git", ["ls-files", "-z", "*.md", ":!:.claude/skills/"], {
    encoding: "utf8",
  });
  if (listed.status !== 0) {
    throw new Error(`git ls-files failed: ${listed.stderr}`);
  }
  const files = listed.stdout.split("\0").filter((entry) => entry.length > 0);
  const problems = files.flatMap((file) =>
    brokenLinks(file, readFileSync(file, "utf8"), readFromDisk),
  );
  if (problems.length > 0) {
    console.error(`Broken links:\n${problems.join("\n")}`);
    process.exit(1);
  }
  console.log(`Links in ${files.length} Markdown files resolve.`);
}
