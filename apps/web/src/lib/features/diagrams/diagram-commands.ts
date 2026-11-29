// The editor's diagram commands (Open, Save, Save to file, Diagram settings), provided by the
// editor page so the menu bar and the shortcuts run the same code. The CommandRegistry takes these over when it
// arrives (11-ui-architecture.md, Commands, menus and shortcuts).
import { getContext, setContext } from "svelte";

export type DiagramCommands = {
  open: () => Promise<void>;
  save: () => Promise<void>;
  saveToFile: () => Promise<void>;
  openSettings: () => void;
  /** False while the diagram is read-only or still opening; Save and Save to file are disabled then. */
  canSave: () => boolean;
};

const contextKey = Symbol("diagram-commands");

export function provideDiagramCommands(commands: DiagramCommands): DiagramCommands {
  return setContext(contextKey, commands);
}

export function useDiagramCommands(): DiagramCommands | undefined {
  return getContext<DiagramCommands | undefined>(contextKey);
}
