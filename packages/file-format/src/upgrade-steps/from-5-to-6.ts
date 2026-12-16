// Format version 5 to 6 (2026-12-16, DM-03.5): `settings.autosave_seconds: null` means autosave
// is off. No app could set `null` before, so a version 5 document's `null` (or a missing value)
// becomes 20, the default, and a number is kept.
import type { DocumentJson, UpgradeStep } from "./index";

/** The autosave interval a diagram gets when it was saved before autosave could be turned off. */
export const defaultAutosaveSeconds = 20;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const fromVersion5To6: UpgradeStep = {
  fromVersion: 5,
  summary: "autosave_seconds null means autosave off; an older null becomes 20",
  upgrade: (document: DocumentJson) => {
    const settings = document.settings;
    if (!isRecord(settings)) {
      return document;
    }
    if (typeof settings.autosave_seconds !== "number") {
      settings.autosave_seconds = defaultAutosaveSeconds;
    }
    return document;
  },
};
