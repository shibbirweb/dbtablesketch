// The message after an undo or redo (SE-04.4, the design preview's undo feedback): it names what
// changed ("Undone: Table users moved") and offers the opposite action as its button. One toast
// at a time: a new undo or redo replaces it. It stands above the canvas controls, so it never covers
// their Undo and Redo (owner, 2026-12-24). Shared by both editors.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";

/** The space between the canvas controls and the message, in pixels. */
const spaceAboveControls = 8;

/**
 * How far the message is raised over where notifications stand, so that it clears the controls;
 * 0 without controls on the page.
 */
export function liftOverControls(
  viewport: { width: number; height: number },
  controlsTop: number | undefined,
): number {
  if (controlsTop === undefined) {
    return 0;
  }
  // The space the notifications keep from the bottom, which is smaller on a phone (svelte-sonner).
  const notificationsBottom = viewport.width <= 600 ? 16 : 24;
  const distance = viewport.height - controlsTop + spaceAboveControls - notificationsBottom;
  return Math.max(0, Math.round(distance));
}

function currentLift(): number {
  const controls = document.querySelector("[data-canvas-controls]");
  return liftOverControls(
    { width: window.innerWidth, height: window.innerHeight },
    controls?.getBoundingClientRect().top,
  );
}

export function showUndoMessage(
  kind: "undo" | "redo",
  label: string,
  runOpposite: () => void,
): void {
  const isUndo = kind === "undo";
  toast(isUndo ? messages.undoFeedback.undone(label) : messages.undoFeedback.redone(label), {
    id: "history",
    duration: 4000,
    style: `bottom: ${currentLift()}px`,
    action: {
      label: isUndo ? messages.undoFeedback.redo : messages.undoFeedback.undo,
      onClick: runOpposite,
    },
  });
}
