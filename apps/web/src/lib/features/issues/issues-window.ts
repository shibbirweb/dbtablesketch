// The Issues panel's virtual window (PF-01.3): with thousands of issues only the rows in view,
// and a few around them, are in the page, through the window the Tables list uses
// (`shell/virtual-window.ts`). The list keeps its look (`space-y-1.5` between the cards, `p-2`
// around them): a spacer above the drawn rows takes the gap after it from the list's own spacing,
// and a spacer below is the list's last child, so it has none.
import { rowOffsets, visibleRows } from "#lib/features/shell/virtual-window.ts";

import type { PanelIssue } from "./panel-issue.ts";

/** The gap between two issue cards (`space-y-1.5`), in pixels. */
export const issueRowGap = 6;
/** The list's padding (`p-2`), in pixels. */
export const issueListPadding = 8;
/** An issue card's height until one is measured: a one-line message and its buttons. */
export const estimatedIssueRowHeight = 66;
/** The rows drawn beyond the view on each side, so a quick scroll shows no gap. */
export const issueOverscanRows = 6;
/**
 * Up to this many issues every card is drawn, as before the window: a diagram's usual issues stay
 * in the page whole (find in page, scrolling one into view), and still fewer than 100 rows.
 */
export const issuesDrawnWhole = 80;

export type IssueWindow = {
  /** The first issue drawn. */
  start: number;
  /** One past the last issue drawn. */
  end: number;
  /** The spacer's height above the drawn issues (0: no spacer). */
  spaceAbove: number;
  /** The spacer's height below the drawn issues (0: no spacer). */
  spaceBelow: number;
};

/** Where each issue card starts, its gap below it included; the last entry is the whole run. */
export function issueOffsets(
  issues: readonly PanelIssue[],
  heightOf: (issue: PanelIssue) => number,
): number[] {
  return rowOffsets(issues, (issue) => heightOf(issue) + issueRowGap);
}

/** The issues to draw for a scroll position of the list, with the spacers around them. */
export function issueWindow(
  offsets: readonly number[],
  scrollTop: number,
  viewHeight: number,
): IssueWindow {
  const issueCount = offsets.length - 1;
  if (issueCount <= issuesDrawnWhole) {
    return { start: 0, end: issueCount, spaceAbove: 0, spaceBelow: 0 };
  }
  const { start, end } = visibleRows(
    offsets,
    Math.max(0, scrollTop - issueListPadding),
    viewHeight,
    issueOverscanRows,
  );
  const total = offsets[issueCount] ?? 0;
  return {
    start,
    end,
    spaceAbove: start > 0 ? offsets[start]! - issueRowGap : 0,
    spaceBelow: end < issueCount ? total - issueRowGap - offsets[end]! : 0,
  };
}
