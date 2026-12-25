import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins";
import { loader } from "fumadocs-core/source";
import { applyMdxPreset } from "fumadocs-mdx/config";
import { defineDocs } from "fumadocs-mdx/macro";

import { remarkComponentTags } from "./docs/remark-component-tags";

/** User docs, copied from docs/wiki/ by scripts/sync-docs.ts before every build. */
const docs = defineDocs({
  dir: "content/docs",
  docs: {
    // The default plugins, plus component tags such as `<InstallWithAi />` in the `.md` pages.
    // The highlighter has no DBML: its code blocks are shown in one color, not refused.
    mdxOptions: applyMdxPreset({
      remarkPlugins: [remarkComponentTags],
      rehypeCodeOptions: { ...rehypeCodeDefaultOptions, fallbackLanguage: "text" },
    }),
  },
});

export const source = loader({
  baseUrl: "/docs",
  source: docs.toFumadocsSource(),
});
