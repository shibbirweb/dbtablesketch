// Keeps a tools page's text in this tab while a signed-out visitor signs in on a server (IM-12.3).
// It is in the tab's session storage only from Create diagram until the page reads it back.
import { toolDialects, type TextToDiagramPageName, type ToolText } from "./tool-pages.ts";

export const keptToolTextStorageKey = "dbtablesketch.tool-text";

type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Keeps the page's text; false when the browser refuses it, as it does over about 5 MB. */
export function keepToolText(
  pageName: TextToDiagramPageName,
  toolText: ToolText,
  storage: () => TabStorage = () => sessionStorage,
): boolean {
  try {
    storage().setItem(keptToolTextStorageKey, JSON.stringify({ pageName, ...toolText }));
    return true;
  } catch {
    return false;
  }
}

/** The text kept for the page, once; null when there is none. Another page's text stays kept. */
export function takeToolText(
  pageName: TextToDiagramPageName,
  storage: () => TabStorage = () => sessionStorage,
): ToolText | null {
  try {
    const keptText = storage().getItem(keptToolTextStorageKey);
    if (keptText === null) {
      return null;
    }
    const kept = JSON.parse(keptText) as Partial<ToolText & { pageName: string }> | null;
    if (typeof kept?.text === "string" && kept.pageName !== pageName) {
      return null;
    }
    storage().removeItem(keptToolTextStorageKey);
    if (typeof kept?.text !== "string") {
      return null;
    }
    const dialect = toolDialects.find((toolDialect) => toolDialect === kept.dialect) ?? null;
    return { text: kept.text, dialect };
  } catch {
    return null;
  }
}
