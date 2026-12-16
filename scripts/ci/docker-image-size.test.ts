// The server image's compressed size check (SV-02.9).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dockerSizeProblems } from "./docker-image-size";

describe("docker image size", () => {
  const budget = { compressedBytes: 17_000_000 };

  test("SV-02.9 an image at or under its budget has no problem", () => {
    expect(dockerSizeProblems(16_000_000, budget)).toEqual([]);
    expect(dockerSizeProblems(17_000_000, budget)).toEqual([]);
  });

  test("SV-02.9 an image over its budget is a problem naming both sizes", () => {
    expect(dockerSizeProblems(17_000_001, budget)).toEqual([
      "Image: 17000001 bytes gzip, over its budget of 17000000 bytes",
    ]);
  });

  test("SV-02.9 performance-budgets.json has the image's compressed size budget", () => {
    const budgets = JSON.parse(
      readFileSync(join(import.meta.dir, "..", "..", "performance-budgets.json"), "utf8"),
    ) as { docker?: { compressedBytes?: unknown } };
    expect(typeof budgets.docker?.compressedBytes).toBe("number");
    expect(budgets.docker?.compressedBytes as number).toBeGreaterThan(0);
  });
});
