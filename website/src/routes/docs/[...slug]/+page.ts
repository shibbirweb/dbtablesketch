import { error } from "@sveltejs/kit";

import { listDocsPages, docsPageComponent } from "#lib/docs/docs-pages.ts";

import type { EntryGenerator, PageLoad } from "./$types";

export const entries: EntryGenerator = () => listDocsPages().map((page) => ({ slug: page.slug }));

export const load: PageLoad = ({ params }) => {
  const slug = params.slug.replace(/^\/+|\/+$/g, "");
  const pageInfo = listDocsPages().find((page) => page.slug === slug);
  const component = docsPageComponent(slug);
  if (!pageInfo || !component) {
    error(404, "Docs page not found");
  }
  return { pageInfo, component };
};
