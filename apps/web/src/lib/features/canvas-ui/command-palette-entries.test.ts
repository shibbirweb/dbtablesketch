import { describe, expect, test, vi } from "vitest";

import type { EditorCommand } from "#lib/commands/command-registry.ts";

import { commandActions } from "./command-palette-entries.ts";

describe("commandActions", () => {
  test("keeps commands that run, in order, with their label and shortcut", () => {
    const runUndo = vi.fn();
    const commands: EditorCommand[] = [
      { id: "edit.undo", label: "Undo", shortcut: "Mod+Z", run: runUndo },
      { id: "edit.redo", label: "Redo", run: () => {} },
    ];

    const actions = commandActions(commands);

    expect(actions.map((action) => [action.key, action.label, action.shortcut])).toEqual([
      ["command:edit.undo", "Undo", "Mod+Z"],
      ["command:edit.redo", "Redo", undefined],
    ]);
    actions[0]?.run();
    expect(runUndo).toHaveBeenCalledOnce();
  });

  test("drops commands without run, unavailable ones and skipped ids", () => {
    const commands: EditorCommand[] = [
      { id: "file.new", label: "New" },
      { id: "file.open", label: "Open", isAvailable: () => false, run: () => {} },
      { id: "file.save", label: "Save", run: () => {} },
      { id: "view.present", label: "Present", isAvailable: () => true, run: () => {} },
    ];

    const actions = commandActions(commands, new Set(["file.save"]));

    expect(actions.map((action) => action.label)).toEqual(["Present"]);
  });
});
