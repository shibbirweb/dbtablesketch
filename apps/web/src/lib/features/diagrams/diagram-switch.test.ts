import { describe, expect, test } from "vitest";

import type { DiagramSummary } from "#lib/storage/storage-adapter.ts";

import { otherDiagrams } from "./diagram-switch.ts";

const now = new Date("2026-12-26T12:00:00Z");
const shop: DiagramSummary = {
  id: "shop",
  name: "Shop",
  dialect: "postgresql",
  tableCount: 2,
  savedAt: "2026-12-26T11:55:00Z",
};

describe("otherDiagrams", () => {
  test("NV-08.1 leaves the open diagram out and keeps the storage's order, with dialect and time", () => {
    const blog: DiagramSummary = { ...shop, id: "blog", name: "Blog", dialect: "mysql" };
    const olderBlog: DiagramSummary = { ...blog, id: "older", savedAt: "2026-12-26T09:00:00Z" };

    expect(otherDiagrams([blog, shop, olderBlog], "shop", now)).toEqual([
      { id: "blog", name: "Blog", detail: "MySQL · 5 minutes ago" },
      { id: "older", name: "Blog", detail: "MySQL · 3 hours ago" },
    ]);
  });

  test("NV-08.1 a diagram without a name is listed as an untitled one", () => {
    expect(otherDiagrams([{ ...shop, name: " " }], "other", now)[0]?.name).toBe("Untitled diagram");
  });
});
