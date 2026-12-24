// The CommandRegistry (11-ui-architecture.md, Commands, menus and shortcuts): every user action
// once, with its label, shortcut, when it is available and what it runs. The menu bar, toolbar
// and keyboard shortcuts read from it, so an action behaves the same wherever it starts.
// `isAvailable` and getter labels read runes, so menus built from them stay current.
import { getContext, setContext } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { isInMenuOrDialog, isTyping, shortcutMatch, type ShortcutMatch } from "./shortcuts.ts";

export type CommandId =
  | "file.new"
  | "file.open"
  | "file.openFromBrowser"
  | "file.linkedFile"
  | "file.import"
  | "file.export"
  | "file.save"
  | "file.saveAs"
  | "file.saveToAccount"
  | "file.autosave"
  | "file.unlinkFile"
  | "file.makeCopy"
  | "file.tagVersion"
  | "file.versionHistory"
  | "file.settings"
  | "file.preferences"
  | "file.close"
  | "edit.undo"
  | "edit.redo"
  | "edit.addTable"
  | "edit.addColumn"
  | "edit.addIndex"
  | "edit.addNote"
  | "edit.group"
  | "edit.cut"
  | "edit.copy"
  | "edit.paste"
  | "edit.duplicate"
  | "edit.selectAll"
  | "edit.search"
  | "edit.delete"
  | "edit.rename"
  | "canvas.selectTool"
  | "canvas.panTool"
  | "canvas.clearSelection"
  | "canvas.nudgeLeft"
  | "canvas.nudgeRight"
  | "canvas.nudgeUp"
  | "canvas.nudgeDown"
  | "canvas.nudgeLeftFar"
  | "canvas.nudgeRightFar"
  | "canvas.nudgeUpFar"
  | "canvas.nudgeDownFar"
  | "canvas.narrowTable"
  | "canvas.widenTable"
  | "canvas.fitTableWidth"
  | "code.format"
  | "code.copyLink"
  | "view.canvas"
  | "view.code"
  | "view.split"
  | "view.docs"
  | "view.zoomIn"
  | "view.zoomOut"
  | "view.resetZoom"
  | "view.fitToView"
  | "view.zoomToSelection"
  | "view.snapToGrid"
  | "view.gridStyle"
  | "view.comments"
  | "view.focusMode"
  | "view.collapseAllTables"
  | "view.expandAllTables"
  | "view.minimap"
  | "view.fullscreen"
  | "view.memoryPanel"
  | "view.leftPanel"
  | "view.rightPanel"
  | "view.nextRegion"
  | "view.previousRegion"
  | "view.present"
  | "help.keyboardShortcuts"
  | "help.docs"
  | "help.about";

export type EditorCommand = {
  id: CommandId;
  label: string;
  /** Shown in menus and matched on key presses: `Mod+Enter`, `T`, `=`, `Shift+1`, `Alt+M`. */
  shortcut?: string;
  /** More keys for the same action, matched but not shown (`+` for zoom in, `Backspace`). */
  extraShortcuts?: string[];
  /**
   * Whether the shortcut also works while typing in a field (Save, Open, toggling the panel).
   * Canvas keys never do (NV-09, CO-19).
   */
  worksWhileTyping?: boolean;
  /**
   * Keys that only act on the canvas (arrow keys): not while focus is on a control in a panel,
   * where the same keys move through it.
   */
  isCanvasKey?: boolean;
  /**
   * The browser runs this key itself (Ctrl/Cmd+V fires its paste event, which carries the
   * clipboard's text without asking for permission); the editor handles that event.
   */
  isBrowserClipboardKey?: boolean;
  /** Whether the action can run now (a table is selected, the diagram can be saved). */
  isAvailable?: () => boolean;
  /** Why it cannot run now, told when its key is pressed; null when there is nothing to say. */
  unavailableReason?: () => string | null;
  /**
   * Whether menus enable the item, when that is stricter than `isAvailable`: the key still runs
   * and says why.
   */
  isEnabledInMenus?: () => boolean;
  /** Shown with a check mark in menus (Autosave). */
  isChecked?: () => boolean;
  /** Whether choosing a checked item closes the menu: one of several choices, not a switch. */
  closesMenu?: boolean;
  /** Left out for an action the editor does not run yet; menus then say so. */
  run?: () => void;
};

const contextKey = Symbol("command-registry");

export class CommandRegistry {
  readonly #commands = new Map<CommandId, EditorCommand>();

  register(...commands: EditorCommand[]): void {
    for (const command of commands) {
      this.#commands.set(command.id, command);
    }
  }

  find(commandId: CommandId): EditorCommand | undefined {
    return this.#commands.get(commandId);
  }

  isAvailable(commandId: CommandId): boolean {
    const command = this.#commands.get(commandId);
    return command !== undefined && (command.isAvailable?.() ?? true);
  }

  /** Runs a command when it exists, is available and is built. */
  run(commandId: CommandId): void {
    const command = this.#commands.get(commandId);
    if (command?.run && (command.isAvailable?.() ?? true)) {
      command.run();
    }
  }

  /**
   * Runs the command whose shortcut the key press matches, and returns whether one did. Nothing
   * runs inside menus and dialogs, and only `worksWhileTyping` commands run inside text fields.
   */
  runShortcut(event: KeyboardEvent): boolean {
    if (isInMenuOrDialog(event.target)) {
      return false;
    }
    const command = this.#findShortcutCommand(event);
    if (!command) {
      return false;
    }
    if (isTyping(event.target) && !command.worksWhileTyping) {
      return false;
    }
    if (command.isBrowserClipboardKey) {
      return false;
    }
    if (command.isCanvasKey && !isOnCanvas(event.target)) {
      return false;
    }
    event.preventDefault();
    if (command.run && (command.isAvailable?.() ?? true)) {
      command.run();
      return true;
    }
    const reason = command.unavailableReason?.() ?? null;
    if (reason !== null) {
      toast(reason);
    }
    return true;
  }

  /**
   * The first command whose shortcut the key press matches by its typed character, or else the
   * first one it matches by the key's position, so the printed character wins on every layout
   * (NV-09.2: German Ctrl+Shift+# types ' and adds an index, not toggles the left panel).
   */
  #findShortcutCommand(event: KeyboardEvent): EditorCommand | undefined {
    const matchKinds: ShortcutMatch[] = ["key", "code"];
    for (const matchKind of matchKinds) {
      for (const command of this.#commands.values()) {
        const shortcuts = [command.shortcut, ...(command.extraShortcuts ?? [])];
        if (
          shortcuts.some((shortcut) => shortcut && shortcutMatch(event, shortcut) === matchKind)
        ) {
          return command;
        }
      }
    }
    return undefined;
  }
}

/**
 * Whether a key press reaches the canvas: nothing in particular has focus, or the canvas does,
 * including the canvas region itself (F6 and Escape focus it, TH-04.5).
 */
function isOnCanvas(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return true;
  }
  return (
    target === document.body ||
    target.matches("[data-editor-region=canvas]") ||
    target.closest("[data-testid=diagram-canvas]") !== null ||
    target.closest("[data-canvas-area]") !== null
  );
}

export function provideCommandRegistry(registry: CommandRegistry): CommandRegistry {
  return setContext(contextKey, registry);
}

export function useCommandRegistry(): CommandRegistry {
  return getContext<CommandRegistry>(contextKey);
}
