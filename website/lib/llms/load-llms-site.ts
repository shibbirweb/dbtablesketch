import { readFileSync } from "node:fs";
import { join } from "node:path";

import { basePath } from "@/lib/base-path";
import { docsPageOrder } from "@/lib/docs/docs-page-order";
import { installWithAiPrompt } from "@/lib/download/install-with-ai";
import { loadShownRelease } from "@/lib/download/load-shown-release";
import { source } from "@/lib/source";

import type { LlmsSite } from "./llms-text";

/** The docs folders, read when the site is built (the build runs in website/). */
const wikiFolder = join(process.cwd(), "..", "docs", "wiki");
const contentFolder = join(process.cwd(), "content", "docs");

/** `/docs/getting-started` and `/docs/getting-started/` are the same page. */
function withTrailingSlash(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}

/** Every docs page in sidebar order, with its title, description, address and Markdown. */
export function loadLlmsSite(): LlmsSite {
  const pagesByUrl = new Map(
    source.getPages().map((docsPage) => [withTrailingSlash(docsPage.url), docsPage]),
  );
  const pages = docsPageOrder(wikiFolder).map((docsUrl) => {
    const docsPage = pagesByUrl.get(docsUrl);
    if (docsPage === undefined) {
      throw new Error(`meta.json lists ${docsUrl}, but the docs source has no such page.`);
    }
    return {
      title: docsPage.data.title ?? "",
      description: docsPage.data.description ?? "",
      url: `${basePath}${docsUrl}`,
      markdown: readFileSync(join(contentFolder, docsPage.path), "utf8"),
    };
  });
  const shownRelease = loadShownRelease();
  return {
    basePath,
    pages,
    installWithAiPrompt: shownRelease === null ? null : installWithAiPrompt(shownRelease),
    shownRelease:
      shownRelease === null
        ? null
        : { version: shownRelease.version, channel: shownRelease.channel },
  };
}
