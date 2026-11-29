// Copies the user docs from docs/wiki/ (the source of truth, plain Markdown that also reads well
// on GitHub) into content/docs/ for Fumadocs, as in SendMock (07-site.md, Docs content). Runs
// before `dev`, `build` and the type check; content/docs/ is generated, not committed. Fumadocs
// turns relative `.md` links into website links itself (components/mdx.tsx).
//
//     bun scripts/sync-docs.ts
import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";

/** Replaces the content folder with a copy of the wiki folder. */
export function syncDocs(wikiFolder: string, contentFolder: string): void {
  rmSync(contentFolder, { recursive: true, force: true });
  cpSync(wikiFolder, contentFolder, { recursive: true });
}

if (import.meta.main) {
  syncDocs(
    join(import.meta.dir, "..", "..", "docs", "wiki"),
    join(import.meta.dir, "..", "content", "docs"),
  );
  console.log("Synced docs/wiki into website/content/docs.");
}
