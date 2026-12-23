import { describe, expect, test } from "vitest";

import { beforeRestoringName, checkVersionInput } from "./version-dialog.ts";
import { describeTaggedTime } from "./version-time.ts";

describe("the Tag a version dialog's fields", () => {
  test("VH-01.1 Tag needs a name of 1 to 100 characters after trimming", () => {
    expect(checkVersionInput({ name: "  ", note: "" })).toEqual({
      canTag: false,
      nameProblem: null,
      noteProblem: null,
    });
    // An emoji is one character, as the server counts.
    expect(checkVersionInput({ name: ` ${"🎉".repeat(100)} `, note: "" }).canTag).toBe(true);
    const tooLong = checkVersionInput({ name: "a".repeat(101), note: "" });
    expect(tooLong.canTag).toBe(false);
    expect(tooLong.nameProblem).toBe("The name can have at most 100 characters.");
  });

  test("VH-01.1 a note may have 2000 characters", () => {
    expect(checkVersionInput({ name: "a", note: "n".repeat(2000) }).canTag).toBe(true);
    const tooLong = checkVersionInput({ name: "a", note: "n".repeat(2001) });
    expect(tooLong.canTag).toBe(false);
    expect(tooLong.noteProblem).toBe("The note can have at most 2000 characters.");
  });
});

test("VH-04.1 the version tagged before restoring always has a name that can be tagged", () => {
  expect(beforeRestoringName("First draft")).toBe("Before restoring First draft");
  const cutName = beforeRestoringName("🎉".repeat(100));
  expect([...cutName]).toHaveLength(100);
  expect(cutName.endsWith("...")).toBe(true);
});

test("VH-02.1 the time a version was tagged follows the locale", () => {
  const taggedAt = "2026-12-23T12:00:00.000Z";
  expect(describeTaggedTime(taggedAt, "en-US")).toMatch(/^Dec 2\d, 2026\D+\d+:\d\d\s[AP]M$/);
  expect(describeTaggedTime(taggedAt, "de")).toMatch(/^2\d\.12\.2026\D+\d\d:\d\d$/);
  expect(describeTaggedTime("unknown")).toBe("unknown");
});
