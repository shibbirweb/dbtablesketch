// The three views of an open diagram (CM-02.3), for the View menu and the command palette of the
// editor and the design preview.
import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";
import { editorViews, type LayoutState } from "#lib/state/layout-state.svelte.ts";

import type { EditorCommand } from "./command-registry.ts";

export function createCodeViewCommands(
  layout: Pick<LayoutState, "view" | "shownView" | "isSplitOffered" | "setView">,
): EditorCommand[] {
  return editorViews.map((view) => ({
    id: `view.${view}` as const,
    label: codeModeMessages.viewCommands[view],
    isAvailable: () => view !== "split" || layout.isSplitOffered,
    isChecked: () => layout.shownView === view,
    closesMenu: true,
    run: () => layout.setView(view),
  }));
}
