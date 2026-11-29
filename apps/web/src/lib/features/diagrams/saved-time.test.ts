import { describe, expect, test } from "vitest";

import { describeSavedTime } from "./saved-time.ts";

describe("describeSavedTime", () => {
  const now = new Date("2026-11-30T12:00:00.000Z");

  test("says how long ago a recent save was", () => {
    expect(describeSavedTime("2026-11-30T11:59:40.000Z", now)).toBe("now");
    expect(describeSavedTime("2026-11-30T11:55:00.000Z", now)).toBe("5 minutes ago");
    expect(describeSavedTime("2026-11-30T09:00:00.000Z", now)).toBe("3 hours ago");
    expect(describeSavedTime("2026-11-29T11:00:00.000Z", now)).toBe("yesterday");
  });

  test("gives the date for a save more than a week ago", () => {
    expect(describeSavedTime("2026-11-03T12:00:00.000Z", now)).toBe("Nov 3, 2026");
  });

  test("returns the stored text when it is not a date", () => {
    expect(describeSavedTime("not a date", now)).toBe("not a date");
  });
});
