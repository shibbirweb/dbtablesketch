import { expect, test } from "vitest";

import { shareImageScale } from "./share-image-scale.ts";

test("SH-04.2 the image has the Standard scale until its longer side would pass the limit", () => {
  expect(shareImageScale({ width: 1000, height: 800 }, 4096)).toBe(1.25);
  for (const size of [
    { width: 9001, height: 700 },
    { width: 333, height: 17_640 },
    { width: 123_457, height: 98_765 },
  ]) {
    const scale = shareImageScale(size, 4096);
    const longerSide = Math.ceil(Math.max(size.width, size.height) * scale);
    expect(longerSide).toBeLessThanOrEqual(4096);
    expect(longerSide).toBeGreaterThan(4090);
  }
});
