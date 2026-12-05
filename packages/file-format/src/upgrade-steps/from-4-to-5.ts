// Format version 4 to 5 (2026-12-06, EX-02.2): a column part of an index may carry `length`, a
// MySQL prefix length. Every version 4 document is a valid version 5 document, so the step only
// moves the version on.
import type { UpgradeStep } from "./index";

export const fromVersion4To5: UpgradeStep = {
  fromVersion: 4,
  summary: "A column index part may hold a MySQL prefix length (length)",
  upgrade: (document) => document,
};
