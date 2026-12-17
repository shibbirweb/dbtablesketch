// The docs for AI agents (WS-05.1, 07-site.md): `/llms.txt` says what DBTableSketch is and
// links every docs page with its description, so an agent given only the site address finds its
// way; `/llms-full.txt` holds the full text of every page. Both are built at export time from the
// same pages and order as the docs sidebar.

export type LlmsDocsPage = {
  title: string;
  description: string;
  /** The page's address on the site, with the base path: `/dbtablesketch/docs/getting-started/`. */
  url: string;
  /** The page's Markdown as written in docs/wiki/, front matter included or not. */
  markdown: string;
};

export type LlmsSite = {
  /** The base path the site is served under, `""` at the root. */
  basePath: string;
  pages: LlmsDocsPage[];
  /** The Install with AI prompt (WS-05.2) for the shown release, null without one. */
  installWithAiPrompt: string | null;
  /** The release `/download/` shows (WS-07.2), null without one. */
  shownRelease: LlmsRelease | null;
};

/** The shown release, as the notice names it. */
export type LlmsRelease = {
  version: string;
  channel: "beta" | "stable";
};

/** What DBTableSketch is, in the words of the README: no promise of unbuilt features. */
export const projectSummary =
  "A self-hostable, open source database diagram (ER diagram) tool: design a schema by drawing tables on a canvas or by writing DBML, and keep both in sync.";

/**
 * Where the project stands: without a shown release there is no release yet; with one, it names
 * the newest release and the Download page (WS-07.9), so the notice never says what is no longer true.
 */
export function developmentNotice(site: Pick<LlmsSite, "basePath" | "shownRelease">): string {
  if (site.shownRelease === null) {
    return "DBTableSketch is under development. There is no release yet; the app on this site is a design preview that runs in the browser. These docs describe only what works today and mark anything planned.";
  }
  return `DBTableSketch is under development. The newest release is DBTableSketch ${site.shownRelease.version} (${site.shownRelease.channel}): run it with Docker or download it from ${site.basePath}/download/. The app on this site runs in the browser. These docs describe only what works today and mark anything planned.`;
}

/** Removes a leading `---` front matter block. */
export function withoutFrontMatter(markdown: string): string {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "");
}

/**
 * The Markdown with each `<InstallWithAi />` line replaced by the prompt under its heading, as the
 * docs page shows it, or removed without a shown release (D3 of the download-page plan).
 */
export function withComponentTexts(markdown: string, installWithAiPrompt: string | null): string {
  if (installWithAiPrompt === null) {
    // The tag's line and the blank lines before it.
    return markdown.replace(/\n*^[ \t]*<InstallWithAi\s*\/>[ \t]*$/gm, "");
  }
  const installWithAiText = [
    "## Install with AI",
    "",
    "```text",
    installWithAiPrompt.trimEnd(),
    "```",
  ].join("\n");
  return markdown.replace(/^[ \t]*<InstallWithAi\s*\/>[ \t]*$/gm, () => installWithAiText);
}

/** `/llms.txt` in the llmstxt.org format: title, summary, notes, then link lists. */
export function buildLlmsText(site: LlmsSite): string {
  const docsLinks = site.pages.map((page) => `- [${page.title}](${page.url}): ${page.description}`);
  return [
    "# DBTableSketch",
    "",
    `> ${projectSummary}`,
    "",
    developmentNotice(site),
    "",
    `- App (runs in the browser): ${site.basePath}/app/`,
    "- Source code (AGPL-3.0): https://github.com/shibbirweb/dbtablesketch",
    "",
    "## Docs",
    "",
    ...docsLinks,
    "",
    "## Optional",
    "",
    `- [Full docs text](${site.basePath}/llms-full.txt): every docs page above in one file`,
    `- [Changelog](${site.basePath}/changelog/): what changed in each release`,
    "",
  ].join("\n");
}

/** `/llms-full.txt`: every docs page in sidebar order, each under its title and address. */
export function buildLlmsFullText(site: LlmsSite): string {
  const pageSections = site.pages.map((page) =>
    [
      `# ${page.title}`,
      "",
      `Source: ${page.url}`,
      "",
      `> ${page.description}`,
      "",
      withComponentTexts(withoutFrontMatter(page.markdown), site.installWithAiPrompt).trim(),
      "",
    ].join("\n"),
  );
  return [
    "# DBTableSketch docs",
    "",
    `> ${projectSummary}`,
    "",
    developmentNotice(site),
    "",
    ...pageSections,
  ].join("\n");
}
