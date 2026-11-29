// The docs pages, read from src/content/docs/ (a copy of docs/wiki/ made by
// scripts/sync-docs.ts before every dev, build and type check). The sidebar order comes from the
// folder's meta.json (07-site.md, Docs content).
import type { Component } from "svelte";

export type DocsPageInfo = {
  /** The path under /docs/ without slashes at either end; "" for the docs home page. */
  slug: string;
  title: string;
  description: string;
};

type DocsFolderMeta = { title?: string; pages?: string[] };

const contentFolder = "/src/content/docs/";

type DocsPageModule = { default: Component; metadata?: Record<string, unknown> };

// Eager: the sidebar needs every page's front matter, which loads the whole module anyway.
const pageModules = import.meta.glob<DocsPageModule>("/src/content/docs/**/*.md", {
  eager: true,
});
const folderMeta = import.meta.glob<DocsFolderMeta>("/src/content/docs/**/meta.json", {
  eager: true,
  import: "default",
});

/** The docs path of a Markdown file: `getting-started.md` is `getting-started`, `index.md` is "". */
export function docsSlugFromFile(filePath: string): string {
  return filePath
    .slice(contentFolder.length)
    .replace(/\.md$/, "")
    .replace(/(^|\/)index$/, "");
}

function textField(metadata: Record<string, unknown> | undefined, field: string): string {
  const value = metadata?.[field];
  return typeof value === "string" ? value : "";
}

/** A docs page's path under the base path, with the trailing slash every website page has. */
export function docsPathname(slug: string): `docs/${string}` {
  return slug === "" ? "docs/" : `docs/${slug}/`;
}

/** Every docs page, in the order of the root meta.json, then the rest by path. */
export function listDocsPages(): DocsPageInfo[] {
  const pages = Object.entries(pageModules).map(([filePath, pageModule]) => {
    const slug = docsSlugFromFile(filePath);
    const metadata = pageModule.metadata;
    return {
      slug,
      title: textField(metadata, "title") || slug,
      description: textField(metadata, "description"),
    };
  });
  const order = folderMeta[`${contentFolder}meta.json`]?.pages ?? [];
  const position = (page: DocsPageInfo) => {
    const index = order.indexOf(page.slug === "" ? "index" : page.slug);
    return index === -1 ? order.length : index;
  };
  return pages.sort(
    (first, second) => position(first) - position(second) || first.slug.localeCompare(second.slug),
  );
}

/** The page component for a docs path, or undefined when there is no such page. */
export function docsPageComponent(slug: string): Component | undefined {
  const filePath = Object.keys(pageModules).find((path) => docsSlugFromFile(path) === slug);
  return filePath ? pageModules[filePath]?.default : undefined;
}
