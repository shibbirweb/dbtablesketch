import { describe, expect, test } from "bun:test";

import {
  buildLlmsFullText,
  buildLlmsText,
  developmentNotice,
  type LlmsSite,
  withComponentTexts,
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
      markdown:
        "---\ntitle: Getting started\n---\n\n## Open the app\n\nClick it.\n\n<InstallWithAi />\n",
    },
  ],
  installWithAiPrompt: null,
  shownRelease: null,
};

const prompt = "Install DBTableSketch 0.1.0-beta.1 on this computer.\n\n  $ docker run image\n";

describe("llms.txt", () => {
  test("WS-05.1 llms.txt says what DBTableSketch is and links every docs page with its description", () => {
    const llmsText = buildLlmsText(site);
    expect(llmsText.startsWith("# DBTableSketch\n\n> A self-hostable, open source")).toBe(true);
    expect(llmsText).toContain(developmentNotice(site));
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

  test("WS-05.2 llms-full.txt has the Install with AI prompt under its heading where a page places it", () => {
    const fullText = buildLlmsFullText({ ...site, installWithAiPrompt: prompt });
    expect(fullText).toContain(
      "Click it.\n\n## Install with AI\n\n```text\nInstall DBTableSketch 0.1.0-beta.1 on this computer.\n\n  $ docker run image\n```\n",
    );
    expect(fullText).not.toContain("<InstallWithAi");
  });

  test("WS-05.2 without a shown release the tag disappears from llms-full.txt", () => {
    const fullText = buildLlmsFullText(site);
    expect(fullText).not.toContain("InstallWithAi");
    expect(fullText).not.toContain("Install with AI");
    expect(fullText).toContain("## Open the app\n\nClick it.\n");
    expect(withComponentTexts("A\n\n<InstallWithAi />\n\nB\n", null)).toBe("A\n\nB\n");
  });

  test("WS-07.9 without a shown release the notice says there is no release yet", () => {
    const notice = developmentNotice(site);
    expect(notice).toContain("There is no release yet");
    expect(notice).not.toContain("/download/");
    expect(buildLlmsText(site)).toContain(notice);
    expect(buildLlmsFullText(site)).toContain(notice);
  });

  test("WS-07.9 with a shown release the notice names it and the Download page", () => {
    const siteWithRelease: LlmsSite = {
      ...site,
      shownRelease: { version: "0.1.0-beta.1", channel: "beta" },
    };
    const notice = developmentNotice(siteWithRelease);
    expect(notice).toContain("DBTableSketch 0.1.0-beta.1 (beta)");
    expect(notice).toContain("/dbtablesketch/download/");
    expect(notice).not.toContain("There is no release yet");
    expect(buildLlmsText(siteWithRelease)).toContain(notice);
    expect(buildLlmsFullText(siteWithRelease)).toContain(notice);
    expect(
      developmentNotice({ basePath: "", shownRelease: { version: "1.0.0", channel: "stable" } }),
    ).toContain("DBTableSketch 1.0.0 (stable): run it with Docker or download it from /download/.");
  });
});
