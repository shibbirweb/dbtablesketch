import { expect, test, vi } from "vitest";

import { loadOnce } from "./load-version-storage.ts";

test("loadOnce loads once, and again only after a failure", async () => {
  const load = vi.fn(async () => "adapter");
  load.mockRejectedValueOnce(new Error("offline"));
  const open = loadOnce(load);
  await expect(open()).rejects.toThrow("offline");
  expect(await Promise.all([open(), open()])).toEqual(["adapter", "adapter"]);
  expect(await open()).toBe("adapter");
  expect(load).toHaveBeenCalledTimes(2);
});
