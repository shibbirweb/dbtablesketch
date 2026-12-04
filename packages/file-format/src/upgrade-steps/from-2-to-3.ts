// Format version 2 to 3 (2026-12-04, TB-14): every entry in `layout.tables` has `locked`, true
// for a table locked in place. Tables saved before could not be locked, so the step adds
// `locked: false` to each entry.
import type { DocumentJson, UpgradeStep } from "./index";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const fromVersion2To3: UpgradeStep = {
  fromVersion: 2,
  summary: "A table's layout says whether it is locked in place (locked)",
  upgrade: (document: DocumentJson) => {
    const layout = document.layout;
    if (!isRecord(layout) || !isRecord(layout.tables)) {
      return document;
    }
    for (const tableLayout of Object.values(layout.tables)) {
      if (isRecord(tableLayout) && !("locked" in tableLayout)) {
        tableLayout.locked = false;
      }
    }
    return document;
  },
};
