// The editor's diagram commands (Open, Save, Save to file, Make a copy, Diagram settings, and
// undo and redo of the real document), provided by the
// editor page so the menu bar and the shortcuts run the same code. The CommandRegistry takes these over when it
// arrives (11-ui-architecture.md, Commands, menus and shortcuts).
import { getContext, setContext } from "svelte";

export type DiagramCommands = {
  open: () => Promise<void>;
  save: () => Promise<void>;
  saveToFile: () => Promise<void>;
  openSettings: () => void;
  /** Make a copy (DM-04.1): a new local diagram with the same content and new ids, opened. */
  makeCopy: () => Promise<void>;
  /** False for the sample and while another tab edits the diagram. */
  canMakeCopy: () => boolean;
  /**
   * Undo and redo of the real document through the core; null for the sample diagram, whose
   * design preview keeps its own history.
   */
  history: DocumentHistory | null;
  /** False while the diagram is read-only or still opening; Save and Save to file are disabled then. */
  canSave: () => boolean;
};

export type DocumentHistory = {
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  canUndo: () => boolean;
  canRedo: () => boolean;
};

const contextKey = Symbol("diagram-commands");

export function provideDiagramCommands(commands: DiagramCommands): DiagramCommands {
  return setContext(contextKey, commands);
}

export function useDiagramCommands(): DiagramCommands | undefined {
  return getContext<DiagramCommands | undefined>(contextKey);
}
