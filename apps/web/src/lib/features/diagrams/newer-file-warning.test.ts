// The newer file banner's text (PG-09.4): none while editable, else the core's reason.
import { describe, expect, test } from "vitest";

import { messages } from "#lib/i18n/en.ts";

import { newerFileWarning } from "./newer-file-warning.ts";

describe("newerFileWarning", () => {
  test("PG-09.4 an editable diagram shows no newer file warning", () => {
    expect(newerFileWarning(false, [])).toBeNull();
    expect(newerFileWarning(false, ["The file was upgraded from version 1."])).toBeNull();
  });

  test("PG-09.4 a read-only file shows the core's first warning", () => {
    const reason =
      "The diagram was saved by a newer version of DBTableSketch (file format version 6; this app reads up to version 5). It is open read-only: update DBTableSketch to edit it.";
    expect(newerFileWarning(true, [reason, "A second warning."])).toBe(reason);
  });

  test("PG-09.4 a read-only file without warnings shows the fallback text", () => {
    expect(newerFileWarning(true, [])).toBe(messages.newerFile.fallback);
  });
});
