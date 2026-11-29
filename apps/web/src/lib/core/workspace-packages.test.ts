// The app's unit tests run with Vitest (vitest.config.ts) and reach the workspace packages the
// core is built on.
import { PROTOCOL_VERSION } from "@dbtablesketch/core-protocol";
import { currentFormatVersion } from "@dbtablesketch/file-format";
import { expect, test } from "vitest";

test("the app reaches the core protocol and file format packages", () => {
  expect(PROTOCOL_VERSION).toBe(1);
  expect(currentFormatVersion).toBe(1);
});
