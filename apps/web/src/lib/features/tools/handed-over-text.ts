// Hands a text from one tools page to another in memory (TL-01.6): never in the address or the
// browser's storage, so a long text works too and nothing of it is left after a reload.
import type { ToolPageName, ToolText } from "./tool-pages.ts";

const handedOverTexts = new Map<ToolPageName, ToolText>();

export function handOverToolText(pageName: ToolPageName, toolText: ToolText): void {
  handedOverTexts.set(pageName, toolText);
}

/** The text handed to the page, once; null when there is none. */
export function takeHandedOverText(pageName: ToolPageName): ToolText | null {
  const toolText = handedOverTexts.get(pageName) ?? null;
  handedOverTexts.delete(pageName);
  return toolText;
}
