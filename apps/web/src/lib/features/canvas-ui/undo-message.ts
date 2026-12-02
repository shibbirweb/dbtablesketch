// The message after an undo or redo (SE-04.4, the design preview's undo feedback): it names what
// changed ("Undone: Table users moved") and offers the opposite action as its button. One toast
// at a time: a new undo or redo replaces it. Shared by both editors.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";

export function showUndoMessage(
  kind: "undo" | "redo",
  label: string,
  runOpposite: () => void,
): void {
  const isUndo = kind === "undo";
  toast(isUndo ? messages.undoFeedback.undone(label) : messages.undoFeedback.redone(label), {
    id: "history",
    duration: 4000,
    action: {
      label: isUndo ? messages.undoFeedback.redo : messages.undoFeedback.undo,
      onClick: runOpposite,
    },
  });
}
