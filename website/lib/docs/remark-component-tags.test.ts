import { describe, expect, test } from "bun:test";

import { componentTagName, type MarkdownNode, remarkComponentTags } from "./remark-component-tags";

describe("component tags in docs Markdown", () => {
  test("WS-05.2 a line holding only a known component's tag places that component", () => {
    expect(componentTagName("<InstallWithAi />")).toBe("InstallWithAi");
    expect(componentTagName("<InstallWithAi/>\n")).toBe("InstallWithAi");
    expect(componentTagName("<UnknownThing />")).toBeNull();
    expect(componentTagName("<div />")).toBeNull();
    expect(componentTagName("<InstallWithAi /> and text")).toBeNull();
  });

  test("WS-05.2 the plugin turns the tag's HTML node into the component and leaves other HTML", () => {
    const tree: MarkdownNode & { children: MarkdownNode[] } = {
      type: "root",
      children: [
        { type: "paragraph", children: [{ type: "text", value: "Text" }] },
        { type: "html", value: "<InstallWithAi />" },
        { type: "html", value: "<!-- a comment -->" },
      ],
    };
    remarkComponentTags()(tree);
    expect(tree.children[1]).toEqual({
      type: "mdxJsxFlowElement",
      name: "InstallWithAi",
      attributes: [],
      children: [],
    });
    expect(tree.children[2]).toEqual({ type: "html", value: "<!-- a comment -->" });
    expect(tree.children[0]).toEqual({
      type: "paragraph",
      children: [{ type: "text", value: "Text" }],
    });
  });
});
