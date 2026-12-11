// The CommandRegistry runs commands by key on `isAvailable` only: `isEnabledInMenus` is a menu
// rule (NV-05.2), so a key such as Ctrl/Cmd+G with no table still runs and says why.
import { afterEach, describe, expect, test, vi } from "vitest";

import { CommandRegistry, type EditorCommand } from "./command-registry.ts";

/** Ctrl+G pressed with nothing focused (a plain object: the tests run without a browser). */
function controlG(): KeyboardEvent {
  return {
    key: "g",
    code: "KeyG",
    metaKey: false,
    ctrlKey: true,
    shiftKey: false,
    altKey: false,
    target: null,
    preventDefault: () => {},
  } as unknown as KeyboardEvent;
}

type KeyPress = Partial<
  Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">
>;

/** A recorded key press with nothing focused (a plain object: the tests run without a browser). */
function keyPress(press: KeyPress): KeyboardEvent {
  return {
    key: "",
    code: "",
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    target: null,
    preventDefault: () => {},
    ...press,
  } as unknown as KeyboardEvent;
}

/** The commands whose shortcuts share keys on some layouts, in the real page's order. */
function layoutCommands() {
  const runUndo = vi.fn();
  const runRedo = vi.fn();
  const runAddIndex = vi.fn();
  const runLeftPanel = vi.fn();
  const undo: EditorCommand = { id: "edit.undo", label: "Undo", shortcut: "Mod+Z", run: runUndo };
  const redo: EditorCommand = {
    id: "edit.redo",
    label: "Redo",
    shortcut: "Mod+Shift+Z",
    extraShortcuts: ["Mod+Y"],
    run: runRedo,
  };
  const addIndex: EditorCommand = {
    id: "edit.addIndex",
    label: "Add index",
    shortcut: "Mod+'",
    run: runAddIndex,
  };
  const leftPanel: EditorCommand = {
    id: "view.leftPanel",
    label: "Left panel",
    shortcut: "Mod+Shift+\\",
    run: runLeftPanel,
  };
  return { undo, redo, addIndex, leftPanel, runUndo, runRedo, runAddIndex, runLeftPanel };
}

describe("CommandRegistry on keyboard layouts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("NV-09.2 DE Ctrl + printed Y redoes, though its key sits where US has Z", () => {
    vi.stubGlobal("HTMLElement", class {});
    const commands = layoutCommands();
    const registry = new CommandRegistry();
    registry.register(commands.undo, commands.redo);

    expect(registry.runShortcut(keyPress({ key: "y", code: "KeyZ", ctrlKey: true }))).toBe(true);
    expect(commands.runRedo).toHaveBeenCalledTimes(1);
    expect(commands.runUndo).not.toHaveBeenCalled();
  });

  test("NV-09.2 DE Mac Cmd + printed Z undoes", () => {
    vi.stubGlobal("HTMLElement", class {});
    const commands = layoutCommands();
    const registry = new CommandRegistry();
    registry.register(commands.undo, commands.redo);

    expect(registry.runShortcut(keyPress({ key: "z", code: "KeyY", metaKey: true }))).toBe(true);
    expect(commands.runUndo).toHaveBeenCalledTimes(1);
    expect(commands.runRedo).not.toHaveBeenCalled();
  });

  test.each([
    { order: "add index first", isAddIndexFirst: true },
    { order: "left panel first", isAddIndexFirst: false },
  ])("NV-09.2 DE Ctrl+Shift+# types ' and adds an index, $order", ({ isAddIndexFirst }) => {
    vi.stubGlobal("HTMLElement", class {});
    const commands = layoutCommands();
    const registry = new CommandRegistry();
    if (isAddIndexFirst) {
      registry.register(commands.addIndex, commands.leftPanel);
    } else {
      registry.register(commands.leftPanel, commands.addIndex);
    }

    const germanHash = keyPress({ key: "'", code: "Backslash", ctrlKey: true, shiftKey: true });
    expect(registry.runShortcut(germanHash)).toBe(true);
    expect(commands.runAddIndex).toHaveBeenCalledTimes(1);
    expect(commands.runLeftPanel).not.toHaveBeenCalled();
  });

  test("NV-09.2 DE Ctrl+Shift+< types > and toggles the left panel", () => {
    vi.stubGlobal("HTMLElement", class {});
    const commands = layoutCommands();
    const registry = new CommandRegistry();
    registry.register(commands.addIndex, commands.leftPanel);

    const germanLessThan = keyPress({
      key: ">",
      code: "IntlBackslash",
      ctrlKey: true,
      shiftKey: true,
    });
    expect(registry.runShortcut(germanLessThan)).toBe(true);
    expect(commands.runLeftPanel).toHaveBeenCalledTimes(1);
    expect(commands.runAddIndex).not.toHaveBeenCalled();
  });
});

describe("CommandRegistry", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("NV-05.2 a command enabled by key but not in menus still runs from its shortcut", () => {
    vi.stubGlobal("HTMLElement", class {});
    const runGroup = vi.fn();
    const registry = new CommandRegistry();
    registry.register({
      id: "edit.group",
      label: "Group",
      shortcut: "Mod+G",
      isAvailable: () => true,
      isEnabledInMenus: () => false,
      run: runGroup,
    });

    expect(registry.isAvailable("edit.group")).toBe(true);
    expect(registry.runShortcut(controlG())).toBe(true);
    expect(runGroup).toHaveBeenCalledTimes(1);

    registry.run("edit.group");
    expect(runGroup).toHaveBeenCalledTimes(2);
  });
});
