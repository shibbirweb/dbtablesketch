// Format version 6 to 7 (2026-12-24, CM-03.7): a diagram keeps its code mode text in `dbml_text`.
// No older diagram was edited as code, so it has none: null.
import type { DocumentJson, UpgradeStep } from "./index";

export const fromVersion6To7: UpgradeStep = {
  fromVersion: 6,
  summary: "dbml_text keeps the code mode text; null in older documents",
  upgrade: (document: DocumentJson) => ({ ...document, dbml_text: null }),
};
