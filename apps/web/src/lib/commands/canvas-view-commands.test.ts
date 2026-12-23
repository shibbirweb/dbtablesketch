// The commands of a canvas that is only looked at (VH-03.1): none of them edits or saves, and the
// keys that would are not theirs.
import { describe, expect, test } from "vitest";

import { createCanvasViewCommands } from "./canvas-view-commands.ts";
import { CommandRegistry } from "./command-registry.ts";

/** A dependency the commands only call when run: any property reads as a function doing nothing. */
function unusedDependency<Dependency>(): Dependency {
  return new Proxy({}, { get: () => () => undefined }) as Dependency;
}

const commands = createCanvasViewCommands({
  lineTableIds: () => [],
  setCommentsShown: () => undefined,
  canvas: unusedDependency(),
  index: unusedDependency(),
  layout: unusedDependency(),
  selection: unusedDependency(),
  viewport: unusedDependency(),
});

describe("the canvas's view commands", () => {
  test("VH-03.1 they zoom, fit, select and switch the view, and nothing else", () => {
    expect(commands.map((command) => command.id).sort()).toEqual([
      "canvas.clearSelection",
      "canvas.panTool",
      "canvas.selectTool",
      "edit.selectAll",
      "view.comments",
      "view.fitToView",
      "view.focusMode",
      "view.gridStyle",
      "view.minimap",
      "view.nextRegion",
      "view.previousRegion",
      "view.resetZoom",
      "view.zoomIn",
      "view.zoomOut",
      "view.zoomToSelection",
    ]);
  });

  test("VH-03.1 no key that edits, undoes, pastes or saves is among them", () => {
    const shortcuts = commands.flatMap((command) => [
      command.shortcut,
      ...(command.extraShortcuts ?? []),
    ]);
    const editingShortcuts = [
      ...["Delete", "Backspace", "Mod+Z", "Mod+Shift+Z", "Mod+Y", "Mod+S", "Mod+Shift+S"],
      ...["Mod+V", "Mod+X", "Mod+D", "Mod+G", "Mod+Enter", "T", "N", "F2", "ArrowLeft"],
    ];
    expect(shortcuts.filter((shortcut) => editingShortcuts.includes(shortcut ?? ""))).toEqual([]);
    const registry = new CommandRegistry();
    registry.register(...commands);
    expect(registry.isAvailable("edit.delete")).toBe(false);
  });
});
