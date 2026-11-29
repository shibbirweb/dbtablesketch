// Decides which CI areas a change touches, so unaffected jobs run as fast no-ops instead of
// being skipped (a skipped required check would block merging). Used by the `changes` job.
//
//     bun scripts/ci/changes.ts   # reads EVENT_NAME, BASE_SHA, HEAD_SHA; writes GITHUB_OUTPUT
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

export type Areas = { rust: boolean; js: boolean; website: boolean };

const allAreas: Areas = { rust: true, js: true, website: true };

const rustPatterns = [
  /^crates\//,
  /^Cargo\.(toml|lock)$/,
  /^rust-toolchain\.toml$/,
  /^rustfmt\.toml$/,
  /^clippy\.toml$/,
];

// Files no JavaScript or TypeScript tool reads: hand-written docs and the license.
const notJsPatterns = [/\.md$/, /^LICENSE$/];

// Everything the GitHub Pages site is built from (website.yml): the website, the app and the
// packages it uses, the user docs, the changelog, the build script and the shared setup.
const websitePatterns = [
  /^website\//,
  /^apps\//,
  /^packages\//,
  /^docs\/wiki\//,
  /^CHANGELOG\.md$/,
  /^scripts\/build-pages-site\.ts$/,
  /^package\.json$/,
  /^bun\.lock$/,
  /^tsconfig\.base\.json$/,
  /^\.nvmrc$/,
];

/** Areas touched by a list of changed paths. A change to CI itself runs everything. */
export function areasFor(files: string[]): Areas {
  if (files.some((file) => file.startsWith(".github/workflows/"))) {
    return { ...allAreas };
  }
  const isRust = (file: string) => rustPatterns.some((pattern) => pattern.test(file));
  const isNotJs = (file: string) => notJsPatterns.some((pattern) => pattern.test(file));
  return {
    rust: files.some(isRust),
    js: files.some((file) => !isRust(file) && !isNotJs(file)),
    website: files.some((file) => websitePatterns.some((pattern) => pattern.test(file))),
  };
}

function changedFiles(baseSha: string, headSha: string): string[] {
  const result = spawnSync("git", ["diff", "--name-only", `${baseSha}...${headSha}`], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`git diff failed: ${result.stderr}`);
  }
  return result.stdout.split("\n").filter((line) => line.length > 0);
}

if (import.meta.main) {
  const eventName = process.env.EVENT_NAME ?? "";
  const baseSha = process.env.BASE_SHA ?? "";
  const headSha = process.env.HEAD_SHA ?? "";
  // Pushes to develop and main, and anything without a base to compare, check every area.
  const areas =
    eventName === "pull_request" && baseSha && headSha
      ? areasFor(changedFiles(baseSha, headSha))
      : { ...allAreas };
  const lines = Object.entries(areas).map(([area, touched]) => `${area}=${touched}`);
  console.log(lines.join("\n"));
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) {
    appendFileSync(outputPath, `${lines.join("\n")}\n`);
  }
}
