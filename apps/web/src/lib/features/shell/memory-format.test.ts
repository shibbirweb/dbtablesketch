import { describe, expect, test } from "vitest";

import { formatBytes } from "./memory-format.ts";

const kilobyte = 1024;
const megabyte = kilobyte * 1024;
const gigabyte = megabyte * 1024;

describe("formatBytes", () => {
  test("PF-02.2 sizes read in KB, MB and GB", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1.5 * kilobyte)).toBe("1.5 KB");
    expect(formatBytes(24 * megabyte)).toBe("24 MB");
    expect(formatBytes(24.4 * megabyte)).toBe("24 MB");
    expect(formatBytes(2 * megabyte)).toBe("2.0 MB");
    expect(formatBytes(1.5 * gigabyte)).toBe("1.5 GB");
    expect(formatBytes(4096 * gigabyte)).toBe("4096 GB");
  });

  test("PF-02.2 a negative size reads as zero", () => {
    expect(formatBytes(-5)).toBe("0 B");
  });
});
