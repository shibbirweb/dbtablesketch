// The order of the docs pages as the `meta.json` files in docs/wiki/ give it, the same order
// Fumadocs uses for the sidebar and the previous / next links (WS-03.2). Tests compare the built
// site with it, and a docs page missing from every `meta.json` is reported, so a new page never
// drops out of the sidebar unnoticed.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

type FolderMeta = {
  title?: string;
  pages?: string[];
};

const markdownExtension = /\.mdx?$/;

/** `---Using the editor---` is a sidebar heading, not a page. */
function isSeparator(entry: string): boolean {
  return /^---.*---$/.test(entry);
}

/** `[Changelog](/changelog)` is a sidebar link to a page outside the docs. */
function isExternalLink(entry: string): boolean {
  return /^\[.+\]\(.+\)$/.test(entry);
}

function readFolderMeta(folder: string): FolderMeta {
  const metaPath = join(folder, "meta.json");
  if (!existsSync(metaPath)) {
    return {};
  }
  return JSON.parse(readFileSync(metaPath, "utf8")) as FolderMeta;
}

function pageFileName(folder: string, pageName: string): string | undefined {
  return [`${pageName}.md`, `${pageName}.mdx`].find((fileName) =>
    existsSync(join(folder, fileName)),
  );
}

/** The docs URL of a wiki page: `index` is its folder's own page. */
function docsUrlPath(slugParts: string[]): string {
  const parts = slugParts.at(-1) === "index" ? slugParts.slice(0, -1) : slugParts;
  return parts.length === 0 ? "/docs/" : `/docs/${parts.join("/")}/`;
}

/** The target of a `[Changelog](/changelog)` entry as the built site writes it: `/changelog/`. */
function sidebarLinkTarget(entry: string): string {
  const target = /\]\((.+)\)$/.exec(entry)?.[1] ?? "";
  return target.startsWith("/") && !target.endsWith("/") ? `${target}/` : target;
}

function folderEntries(
  wikiFolder: string,
  slugParts: string[],
  includeSidebarLinks: boolean,
): string[] {
  const folder = join(wikiFolder, ...slugParts);
  const meta = readFolderMeta(folder);
  if (meta.pages === undefined) {
    throw new Error(`${join(folder, "meta.json")} must list its pages in "pages".`);
  }
  const ordered: string[] = [];
  for (const entry of meta.pages) {
    if (isSeparator(entry)) {
      continue;
    }
    if (isExternalLink(entry)) {
      if (includeSidebarLinks) {
        ordered.push(sidebarLinkTarget(entry));
      }
      continue;
    }
    const pageFile = pageFileName(folder, entry);
    if (pageFile !== undefined) {
      ordered.push(docsUrlPath([...slugParts, entry]));
      continue;
    }
    const subfolder = join(folder, entry);
    if (existsSync(subfolder) && statSync(subfolder).isDirectory()) {
      ordered.push(...folderEntries(wikiFolder, [...slugParts, entry], includeSidebarLinks));
      continue;
    }
    throw new Error(
      `${join(folder, "meta.json")} lists "${entry}", which is no page or folder there.`,
    );
  }
  return ordered;
}

/** Every docs page URL (`/docs/getting-started/`) in sidebar order, read from the meta.json files. */
export function docsPageOrder(wikiFolder: string): string[] {
  return folderEntries(wikiFolder, [], false);
}

/**
 * The sidebar's links in order: the docs pages plus link entries such as the changelog
 * (`/changelog/`), which Fumadocs also offers as previous / next pages.
 */
export function sidebarLinkOrder(wikiFolder: string): string[] {
  return folderEntries(wikiFolder, [], true);
}

function allPageUrls(wikiFolder: string, slugParts: string[] = []): string[] {
  const folder = join(wikiFolder, ...slugParts);
  const urls: string[] = [];
  for (const entry of readdirSync(folder).sort()) {
    const path = join(folder, entry);
    if (statSync(path).isDirectory()) {
      urls.push(...allPageUrls(wikiFolder, [...slugParts, entry]));
    } else if (markdownExtension.test(entry)) {
      urls.push(docsUrlPath([...slugParts, entry.replace(markdownExtension, "")]));
    }
  }
  return urls;
}

/** Docs pages that no meta.json lists, so they would be missing from the sidebar. */
export function pagesMissingFromSidebar(wikiFolder: string): string[] {
  const listed = new Set(docsPageOrder(wikiFolder));
  return allPageUrls(wikiFolder).filter((url) => !listed.has(url));
}
