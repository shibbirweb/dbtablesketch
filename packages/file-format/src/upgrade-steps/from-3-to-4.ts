// Format version 3 to 4 (2026-12-04, RL-12): an entry in `layout.relationships` may carry
// `route`, a line shaped by hand. Every version 3 document is a valid version 4 document, so the
// step only moves the version on.
import type { UpgradeStep } from "./index";

export const fromVersion3To4: UpgradeStep = {
  fromVersion: 3,
  summary: "A relationship's layout may hold a line shaped by hand (route)",
  upgrade: (document) => document,
};
