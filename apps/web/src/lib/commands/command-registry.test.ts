// The CommandRegistry runs commands by key on `isAvailable` only: `isEnabledInMenus` is a menu
// rule (NV-05.2), so a key such as Ctrl/Cmd+G with no table still runs and says why.
import { afterEach, describe, expect, test, vi } from "vitest";

import { CommandRegistry } from "./command-registry.ts";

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
