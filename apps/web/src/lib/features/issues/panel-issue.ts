// What the Issues panel shows for one issue (EX-12): its severity and message, the table it is
// about (for "Show on canvas") and an optional one-click fix.
export type IssueFix = { label: string; apply: () => void };

export type PanelIssue = {
  id: string;
  severity: "warning" | "error";
  message: string;
  /** The table the issue is about; the panel offers to show it on the canvas. */
  tableId?: string;
  tableName?: string;
  /** Read only for the rows the panel draws, so an editor may build it then (a getter). */
  fix?: IssueFix;
};
