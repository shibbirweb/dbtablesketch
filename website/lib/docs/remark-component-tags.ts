// The docs in docs/wiki are plain Markdown (`.md`, read on GitHub too), which Fumadocs compiles
// without JSX, so a component tag would be dropped as raw HTML. This remark plugin turns a line
// that holds only a known component's tag, such as `<InstallWithAi />` (D3 of the download-page
// plan), into that component, which `getMDXComponents()` provides. GitHub shows nothing for the
// tag. Other HTML is left as it is.

/** The components a docs page may place with a tag of its own line. */
export const docsComponentNames = ["InstallWithAi"] as const;

/** The Markdown nodes this plugin reads or writes (the shape of mdast and mdast-util-mdx-jsx). */
export type MarkdownNode = {
  type: string;
  value?: string;
  name?: string | null;
  attributes?: unknown[];
  children?: MarkdownNode[];
};

/** The component a raw HTML line places, or null when it is not exactly a known tag. */
export function componentTagName(html: string): string | null {
  const name = /^<([A-Z][A-Za-z]*)\s*\/>$/.exec(html.trim())?.[1];
  if (name === undefined) {
    return null;
  }
  return (docsComponentNames as readonly string[]).includes(name) ? name : null;
}

function replaceComponentTags(node: MarkdownNode): void {
  for (const child of node.children ?? []) {
    const name = child.type === "html" ? componentTagName(child.value ?? "") : null;
    if (name !== null) {
      child.type = "mdxJsxFlowElement";
      child.name = name;
      child.attributes = [];
      child.children = [];
      delete child.value;
      continue;
    }
    replaceComponentTags(child);
  }
}

/** The remark plugin: run on every docs page before it becomes HTML. */
export function remarkComponentTags() {
  return (tree: MarkdownNode) => {
    replaceComponentTags(tree);
  };
}
