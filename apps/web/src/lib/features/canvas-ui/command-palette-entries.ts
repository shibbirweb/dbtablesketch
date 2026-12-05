// What the command palette (NV-03) shows, given by each editor: actions in order, tables, and a
// column finder for the search.
import type { EditorCommand } from "#lib/commands/command-registry.ts";

export type PaletteAction = { key: string; label: string; shortcut?: string; run: () => void };
export type PaletteTable = { id: string; name: string; columnCount: number };
export type PaletteColumn = {
  id: string;
  tableId: string;
  tableName: string;
  name: string;
  type: string;
};
/** Finds columns for a search; may answer later (the real editor asks the core). */
export type PaletteColumnFinder = (search: string) => PaletteColumn[] | Promise<PaletteColumn[]>;

/** The menu commands that can run now, as palette actions, leaving out `skippedIds`. */
export function commandActions(
  commands: EditorCommand[],
  skippedIds: ReadonlySet<string> = new Set(),
): PaletteAction[] {
  return commands
    .filter((command) => command.run && !skippedIds.has(command.id))
    .filter((command) => command.isAvailable?.() ?? true)
    .map((command) => ({
      key: `command:${command.id}`,
      label: command.label,
      shortcut: command.shortcut,
      run: () => command.run?.(),
    }));
}
