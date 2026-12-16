// Which File menu commands each mode registers (D2 of the server-saving plan): server mode never
// offers another save place, so Save as, the autosave switch, the linked-file items and
// Preferences are left out there, and static mode keeps all of them (PG-11.1, PG-17.2, PG-09.8).
import { describe, expect, test, vi } from "vitest";

import { messages } from "#lib/i18n/en.ts";

import { CommandRegistry, type CommandId } from "./command-registry.ts";
import { createEditorCommands, staticModeOnlyCommandIds } from "./editor-commands.ts";

// app-info.ts reads the build's globals, which Vitest does not define; the commands need only docsUrl.
vi.mock("#lib/app-info.ts", () => ({ docsUrl: "https://docs.example.test/" }));

/** A dependency the commands only call when run: any property reads as a function doing nothing. */
function unusedDependency<Dependency>(): Dependency {
  return new Proxy({}, { get: () => () => undefined }) as Dependency;
}

function editorCommands(isServerMode: boolean) {
  const registry = new CommandRegistry();
  registry.register(
    ...createEditorCommands({
      diagramCommands: { ...unusedDependency(), history: null, canSave: () => true },
      actions: unusedDependency(),
      columnActions: unusedDependency(),
      relationshipActions: unusedDependency(),
      indexActions: unusedDependency(),
      clipboard: unusedDependency(),
      notesAndGroups: unusedDependency(),
      addNoteForWriting: () => undefined,
      lineTableIds: () => [],
      closeDiagram: () => undefined,
      startNewDiagram: () => undefined,
      openShortcutsSheet: () => undefined,
      openAboutDialog: () => undefined,
      openPreferences: () => undefined,
      openFromDevice: () => undefined,
      openFromBrowser: () => undefined,
      autosave: { isOn: () => true, toggle: () => undefined },
      setCommentsShown: () => undefined,
      canvas: unusedDependency(),
      index: unusedDependency(),
      layout: unusedDependency(),
      selection: unusedDependency(),
      viewport: unusedDependency(),
      isEditable: () => true,
      isServerMode,
    }),
  );
  return registry;
}

const hiddenInServerMode: CommandId[] = [
  "file.saveAs",
  "file.autosave",
  "file.linkedFile",
  "file.unlinkFile",
  "file.preferences",
];

describe("editor commands by mode", () => {
  test("DM-03.1 server mode registers Save but not Save as, the autosave switch, the linked-file items or Preferences", () => {
    const registry = editorCommands(true);
    expect(registry.find("file.save")).toBeDefined();
    for (const commandId of hiddenInServerMode) {
      expect(registry.find(commandId), commandId).toBeUndefined();
    }
    expect([...staticModeOnlyCommandIds].sort()).toEqual([...hiddenInServerMode].sort());
    // Make a copy stays: it creates the copy on the server.
    expect(registry.find("file.makeCopy")).toBeDefined();
  });

  test("DM-03.1 server mode's File > Open names this server for the diagram list", () => {
    expect(editorCommands(true).find("file.openFromBrowser")?.label).toBe(
      messages.menus.openFromServer,
    );
    expect(editorCommands(false).find("file.openFromBrowser")?.label).toBe(
      messages.menus.openFromBrowser,
    );
  });

  test("static mode keeps Save as, the autosave switch, the linked-file items and Preferences", () => {
    const registry = editorCommands(false);
    for (const commandId of hiddenInServerMode) {
      expect(registry.find(commandId), commandId).toBeDefined();
    }
  });
});
