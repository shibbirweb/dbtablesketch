// The schema waits while the code has errors (CM-04.7): what would change it is disabled and says why,
// while moving, resizing, locking and selecting tables go on. Reads the reason from the page, null
// while nothing stops the schema.
import type { Operation } from "@dbtablesketch/core-protocol";

import type { CommandId, EditorCommand } from "./command-registry.ts";

export type SchemaPause = () => string | null;

/** Commands that change what the code says. */
const schemaCommandIds: ReadonlySet<CommandId> = new Set<CommandId>([
  "file.import",
  "edit.addTable",
  "edit.addNote",
  "edit.group",
  "edit.addColumn",
  "edit.addIndex",
  "edit.cut",
  "edit.paste",
  "edit.duplicate",
  "edit.delete",
  "edit.rename",
]);

/** Whether an operation changes something the code says: everything but places and sizes. */
export function changesSchema(operation: Operation): boolean {
  return !operation.op.startsWith("layout.");
}

/** The commands with the ones that change the schema unavailable while it waits. */
export function withSchemaPause(
  commands: readonly EditorCommand[],
  schemaPause: SchemaPause,
): EditorCommand[] {
  for (const command of commands) {
    if (schemaCommandIds.has(command.id)) {
      const isAvailable = command.isAvailable;
      command.isAvailable = () => schemaPause() === null && (isAvailable?.() ?? true);
      command.unavailableReason = schemaPause;
    }
  }
  return [...commands];
}
