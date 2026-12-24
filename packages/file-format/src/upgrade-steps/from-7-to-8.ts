// Format version 7 to 8 (2026-12-25, CM-13): `settings.code_relationships` says where code mode
// writes a relationship. Every older diagram's code has it as a `Ref` of its own: `separate`.
import type { DocumentJson, UpgradeStep } from "./index";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const fromVersion7To8: UpgradeStep = {
  fromVersion: 7,
  summary: "settings.code_relationships, where code mode writes relationships; separate as before",
  upgrade: (document: DocumentJson) => {
    if (isRecord(document.settings)) {
      document.settings.code_relationships = "separate";
    }
    return document;
  },
};
