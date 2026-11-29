// Markdown pages compiled by mdsvex: the page component and its front matter.
declare module "*.md" {
  import type { Component } from "svelte";

  export const metadata: Record<string, unknown> | undefined;
  const markdownPage: Component;
  export default markdownPage;
}
