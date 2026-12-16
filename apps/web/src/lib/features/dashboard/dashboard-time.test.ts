// The dashboard card's time text with a fixed clock (DM-11.2). Times are built in local time, so
// the calendar steps hold in any time zone the tests run in.
import { describe, expect, test } from "vitest";

import { describeDashboardTime, describeExactTime } from "./dashboard-time.ts";

/** Noon on 17 Dec 2026 in local time. */
const now = new Date(2026, 11, 17, 12, 0, 0);

function localTime(month: number, day: number, hours: number, minutes = 0, seconds = 0): string {
  return new Date(2026, month, day, hours, minutes, seconds).toISOString();
}

describe("describeDashboardTime", () => {
  test("DM-11.2 each step: just now, minutes, hours, yesterday, days and a date from 7 days on", () => {
    expect(describeDashboardTime(localTime(11, 17, 11, 59, 30), now)).toBe("just now");
    expect(describeDashboardTime(localTime(11, 17, 11, 55), now)).toBe("5 minutes ago");
    expect(describeDashboardTime(localTime(11, 17, 9), now)).toBe("3 hours ago");
    expect(describeDashboardTime(localTime(11, 16, 15), now)).toBe("yesterday");
    expect(describeDashboardTime(localTime(11, 13, 12), now)).toBe("4 days ago");
    expect(describeDashboardTime(localTime(11, 11, 8), now)).toBe("6 days ago");
    expect(describeDashboardTime(localTime(11, 10, 23), now)).toBe("10 Dec 2026");
    expect(describeDashboardTime(localTime(11, 9, 12), now)).toBe("9 Dec 2026");
    expect(describeDashboardTime(localTime(11, 2, 12), now)).toBe("2 Dec 2026");
  });

  test("DM-11.2 yesterday is one calendar day back in local time, not 24 hours", () => {
    const earlyMorning = new Date(2026, 11, 17, 1, 0, 0);
    expect(describeDashboardTime(localTime(11, 16, 23), earlyMorning)).toBe("yesterday");
    expect(describeDashboardTime(localTime(11, 17, 0, 30), earlyMorning)).toBe("30 minutes ago");
  });

  test("a time a little ahead of the clock reads just now, and text that is not a date stays", () => {
    expect(describeDashboardTime(localTime(11, 17, 12, 0, 20), now)).toBe("just now");
    expect(describeDashboardTime("not a date", now)).toBe("not a date");
  });
});

describe("describeExactTime", () => {
  test("DM-11.2 the tooltip shows the exact local date and time", () => {
    const exact = describeExactTime(localTime(11, 2, 9, 5));
    expect(exact).toContain("2 December 2026");
    expect(exact).toContain("09:05");
    expect(exact).toMatch(/Wednesday/);
    expect(describeExactTime("not a date")).toBe("not a date");
  });
});
