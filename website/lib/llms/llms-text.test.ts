import { describe, expect, test } from "bun:test";

import {
  buildLlmsFullText,
  buildLlmsText,
  developmentNotice,
  type LlmsSite,
  withoutFrontMatter,
} from "./llms-text";

const site: LlmsSite = {
  basePath: "/dbtablesketch",
  pages: [
    {
      title: "Introduction",
      description: "What DBTableSketch is.",
      url: "/dbtablesketch/docs/",
      markdown: "---\ntitle: Introduction\ndescription: What DBTableSketch is.\n---\n\nHello.\n",
    },
    {
      title: "Getting started",
      description: "Open the app.",
      url: "/dbtablesketch/docs/getting-started/",
      markdown: "---\ntitle: Getting started\n---\n\n## Open the app\n\nClick it.\n",
    },
  ],
};

describe("llms.txt", () => {
  test("WS-05.1 llms.txt says what DBTableSketch is and links every docs page with its description", () => {
    const llmsText = buildLlmsText(site);
    expect(llmsText.startsWith("# DBTableSketch\n\n> A self-hostable, open source")).toBe(true);
    expect(llmsText).toContain(developmentNotice);
    expect(llmsText).toContain(
      "## Docs\n\n- [Introduction](/dbtablesketch/docs/): What DBTableSketch is.\n- [Getting started](/dbtablesketch/docs/getting-started/): Open the app.\n",
    );
    expect(llmsText).toContain("[Full docs text](/dbtablesketch/llms-full.txt)");
  });

  test("WS-05.1 llms-full.txt holds every page's full text in order, without front matter", () => {
    const fullText = buildLlmsFullText(site);
    const introductionAt = fullText.indexOf("# Introduction\n\nSource: /dbtablesketch/docs/\n");
    const gettingStartedAt = fullText.indexOf("# Getting started\n");
    expect(introductionAt).toBeGreaterThan(0);
    expect(gettingStartedAt).toBeGreaterThan(introductionAt);
    expect(fullText).toContain("Hello.");
    expect(fullText).toContain("## Open the app\n\nClick it.");
    expect(fullText).not.toContain("title: Getting started");
  });

  test("front matter is removed only at the start", () => {
    expect(withoutFrontMatter("---\ntitle: A\n---\n\nText\n\n---\n")).toBe("Text\n\n---\n");
    expect(withoutFrontMatter("No front matter")).toBe("No front matter");
  });
});
