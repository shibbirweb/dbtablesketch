import { describe, expect, test } from "vitest";

import {
  estimatedIssueRowHeight,
  issueListPadding,
  issueOffsets,
  issueRowGap,
  issueWindow,
  issuesDrawnWhole,
} from "./issues-window.ts";
import type { PanelIssue } from "./panel-issue.ts";

function warning(position: number): PanelIssue {
  return {
    id: `table_without_primary_key-${position}`,
    severity: "warning",
    message: `table_${position} has no primary key`,
    tableId: `table-${position}`,
    tableName: `table_${position}`,
  };
}

/** Some cards wrap their message onto a second line, as a long table name does. */
function heightOf(issue: PanelIssue): number {
  return issue.id.endsWith("7") ? estimatedIssueRowHeight + 18 : estimatedIssueRowHeight;
}

describe("the Issues panel's window", () => {
  test("PF-01.3 with 5,000 issues the Issues panel draws fewer than 100 rows at any scroll position", () => {
    const issues = Array.from({ length: 5000 }, (_unused, position) => warning(position));
    const offsets = issueOffsets(issues, heightOf);
    const viewHeight = 900;
    // The list's whole scroll height: the padding around the cards, no gap after the last one.
    const scrollHeight = offsets.at(-1)! - issueRowGap + issueListPadding * 2;
    for (const scrollTop of [0, scrollHeight / 3, scrollHeight / 2, scrollHeight - viewHeight]) {
      const drawn = issueWindow(offsets, scrollTop, viewHeight);
      expect(drawn.end - drawn.start).toBeLessThan(100);
      // The cards drawn cover the view.
      const firstTop = issueListPadding + offsets[drawn.start]!;
      const lastBottom = issueListPadding + offsets[drawn.end]! - issueRowGap;
      expect(firstTop).toBeLessThanOrEqual(Math.max(issueListPadding, scrollTop));
      expect(lastBottom).toBeGreaterThanOrEqual(
        Math.min(scrollHeight - issueListPadding, scrollTop + viewHeight),
      );
      // The spacers keep the list's height: each card where it would be with every card drawn.
      const drawnHeight = offsets[drawn.end]! - offsets[drawn.start]! - issueRowGap;
      const gapAfterSpaceAbove = drawn.spaceAbove > 0 ? issueRowGap : 0;
      const gapBeforeSpaceBelow = drawn.spaceBelow > 0 ? issueRowGap : 0;
      expect(
        drawn.spaceAbove +
          gapAfterSpaceAbove +
          drawnHeight +
          gapBeforeSpaceBelow +
          drawn.spaceBelow,
      ).toBe(offsets.at(-1)! - issueRowGap);
      expect(drawn.spaceAbove + gapAfterSpaceAbove).toBe(offsets[drawn.start]!);
    }
  });

  test("PF-01.3 up to 80 issues every card is drawn with no spacer, as before, and more are windowed", () => {
    const issues = Array.from({ length: issuesDrawnWhole }, (_unused, position) =>
      warning(position),
    );
    const whole = issueWindow(issueOffsets(issues, heightOf), 0, 300);
    expect(whole).toEqual({ start: 0, end: issuesDrawnWhole, spaceAbove: 0, spaceBelow: 0 });
    const windowed = issueWindow(
      issueOffsets([...issues, warning(issuesDrawnWhole)], heightOf),
      0,
      300,
    );
    expect(windowed.start).toBe(0);
    expect(windowed.end).toBeLessThan(issuesDrawnWhole);
    expect(windowed.spaceBelow).toBeGreaterThan(0);
  });

  test("PF-01.3 scrolled to the end, the last issue is drawn and nothing is left below it", () => {
    const issues = Array.from({ length: 5000 }, (_unused, position) => warning(position));
    const offsets = issueOffsets(issues, heightOf);
    const scrollHeight = offsets.at(-1)! - issueRowGap + issueListPadding * 2;
    const drawn = issueWindow(offsets, scrollHeight - 700, 700);
    expect(drawn.end).toBe(5000);
    expect(drawn.spaceBelow).toBe(0);
    expect(drawn.start).toBeGreaterThan(4900);
  });
});
