import { expect, test } from "vitest";

import { embedSnippet } from "./embed-snippet.ts";

const address = "https://diagrams.example/embed/abcdefghijklmnopqrstuv";

test("SH-03.1 the snippet is a frame of the embed, named after the diagram", () => {
  expect(embedSnippet(address, "Online shop")).toBe(
    `<iframe src="${address}" title="Online shop" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>`,
  );
});

test("SH-03.1 a name cannot leave the title", () => {
  const name = `"><script>alert(1)</script> & 'more'`;
  const snippet = embedSnippet(address, name);
  expect(snippet).toContain(
    `title="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; 'more'" width=`,
  );
  expect(snippet).not.toContain("<script>");
});
