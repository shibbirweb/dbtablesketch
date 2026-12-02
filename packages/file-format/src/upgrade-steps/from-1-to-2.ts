// Format version 1 to 2 (2026-12-02, RL-04.2): an entry in `layout.relationships` may carry
// `flow_reversed`, and its `bend` became optional. Every version 1 document is a valid version 2
// document, so the step only moves the version on.
import type { UpgradeStep } from "./index";

export const fromVersion1To2: UpgradeStep = {
  fromVersion: 1,
  summary: "A relationship's layout may reverse its line's flow (flow_reversed); bend is optional",
  upgrade: (document) => document,
};
