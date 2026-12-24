import { fromMarkdown } from "mdast-util-from-markdown";
import { expect, test } from "vitest";

import { markdownImageWithLink, markdownLink } from "./markdown-texts.ts";

const shareLink = "https://example.com/s/abc";
const imageAddress = "https://example.com/api/shared/abc/image.png";

test("SH-04.1 brackets and backslashes in the name are escaped", () => {
  expect(markdownLink("orders [v2]", shareLink)).toBe(
    "[orders \\[v2\\]](https://example.com/s/abc)",
  );
  expect(markdownImageWithLink("orders [v2]", imageAddress, shareLink)).toBe(
    "[![orders \\[v2\\]](https://example.com/api/shared/abc/image.png)](https://example.com/s/abc)",
  );
  expect(markdownLink("a\\b", shareLink)).toBe("[a\\\\b](https://example.com/s/abc)");
});

test("SH-04.1 a name of two lines stays one link, and other names are as they are", () => {
  expect(markdownLink("Online\r\n\r\nshop", shareLink)).toBe(
    "[Online shop](https://example.com/s/abc)",
  );
  expect(markdownLink("Größe (v2) & more", shareLink)).toBe(
    "[Größe (v2) & more](https://example.com/s/abc)",
  );
});

test("SH-04.1 a reader of Markdown gets the name, the image and the link back", () => {
  for (const diagramName of ["orders [v2]", "a\\", "]( [x](y)", "back \\[ slash"]) {
    const linkTree = fromMarkdown(markdownLink(diagramName, shareLink));
    expect(linkTree.children[0]).toMatchObject({
      type: "paragraph",
      children: [
        { type: "link", url: shareLink, children: [{ type: "text", value: diagramName }] },
      ],
    });
    const imageTree = fromMarkdown(markdownImageWithLink(diagramName, imageAddress, shareLink));
    expect(imageTree.children[0]).toMatchObject({
      type: "paragraph",
      children: [
        {
          type: "link",
          url: shareLink,
          children: [{ type: "image", url: imageAddress, alt: diagramName }],
        },
      ],
    });
  }
});
