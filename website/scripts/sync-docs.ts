// Copies the user docs from docs/wiki/ (the source of truth, plain Markdown that also reads well
// on GitHub) into src/content/docs/ for the website, as in SendMock (07-site.md, Docs content).
// Runs before `dev`, `build` and the type check; src/content/docs/ is generated, not committed.
//
// Links between docs pages are written for GitHub (`getting-started.md#first-diagram`); the
// copy turns them into website paths (`getting-started/#first-diagram`), and links to other
// repository files into links to the file on GitHub.
//
//     bun scripts/sync-docs.ts
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, posix, relative } from "node:path";

const sourceRepositoryUrl = "https://github.com/shibbirweb/dbtablesketch/blob/develop";

/** The docs path of a wiki file: `getting-started.md` is `getting-started`, `index.md` is "". */
export function docsSlugFromWikiFile(wikiFile: string): string {
  return wikiFile.replace(/\.md$/, "").replace(/(^|\/)index$/, "");
}

/**
 * Where a link written in a wiki page points on the website. `wikiFile` is the page's path
 * inside docs/wiki/ (`guides/canvas.md`); links that are not relative file links stay as they are.
 */
export function websiteLinkTarget(wikiFile: string, linkTarget: string): string {
  if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(linkTarget)) {
    return linkTarget;
  }
  const [filePart = "", ...anchorParts] = linkTarget.split("#");
  const anchor = anchorParts.length > 0 ? `#${anchorParts.join("#")}` : "";
  const repositoryPath = posix.normalize(
    posix.join("docs/wiki", posix.dirname(wikiFile), filePart),
  );
  if (!repositoryPath.startsWith("docs/wiki/") || !filePart.endsWith(".md")) {
    return `${sourceRepositoryUrl}/${repositoryPath}${anchor}`;
  }
  const pageFolder = posix.join("docs", docsSlugFromWikiFile(wikiFile));
  const targetFolder = posix.join(
    "docs",
    docsSlugFromWikiFile(repositoryPath.slice("docs/wiki/".length)),
  );
  const relativePath = posix.relative(pageFolder, targetFolder);
  return `${relativePath === "" ? "." : relativePath}/${anchor}`;
}

/** A wiki page with its Markdown links pointed at website paths; code blocks are left alone. */
export function rewriteWikiLinks(wikiFile: string, markdown: string): string {
  let isInCodeBlock = false;
  return markdown
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        isInCodeBlock = !isInCodeBlock;
        return line;
      }
      if (isInCodeBlock) {
        return line;
      }
      return line.replace(
        /(\]\()([^)\s]+)(\))/g,
        (_match, opening: string, target: string, closing: string) =>
          `${opening}${websiteLinkTarget(wikiFile, target)}${closing}`,
      );
    })
    .join("\n");
}

function wikiFilesUnder(folder: string, wikiFolder: string): string[] {
  return readdirSync(folder).flatMap((entry) => {
    const path = join(folder, entry);
    return statSync(path).isDirectory()
      ? wikiFilesUnder(path, wikiFolder)
      : [relative(wikiFolder, path).split("\\").join("/")];
  });
}

/** Replaces the content folder with a copy of the wiki folder, links rewritten. */
export function syncDocs(wikiFolder: string, contentFolder: string): number {
  rmSync(contentFolder, { recursive: true, force: true });
  const wikiFiles = wikiFilesUnder(wikiFolder, wikiFolder);
  for (const wikiFile of wikiFiles) {
    const targetPath = join(contentFolder, wikiFile);
    mkdirSync(dirname(targetPath), { recursive: true });
    if (wikiFile.endsWith(".md")) {
      writeFileSync(
        targetPath,
        rewriteWikiLinks(wikiFile, readFileSync(join(wikiFolder, wikiFile), "utf8")),
      );
    } else {
      cpSync(join(wikiFolder, wikiFile), targetPath);
    }
  }
  return wikiFiles.length;
}

if (import.meta.main) {
  const wikiFolder = join(import.meta.dir, "..", "..", "docs", "wiki");
  const contentFolder = join(import.meta.dir, "..", "src", "content", "docs");
  const fileCount = syncDocs(wikiFolder, contentFolder);
  console.log(`Synced ${fileCount} files from docs/wiki into website/src/content/docs.`);
}
