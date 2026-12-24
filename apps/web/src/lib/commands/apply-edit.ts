// One edit as one `session.apply` (D14): a refused change shows a toast and leaves the diagram as
// it was (11-ui-architecture.md, Errors), and a change to a table makes it the table edited last,
// where Ctrl/Cmd+Enter adds a column when nothing is selected (CO-01.2). Table and column actions
// both go through here.
import type { Id, Operation } from "@dbtablesketch/core-protocol";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import { TableCapError } from "#lib/state/table-cap.ts";

import { changesSchema, type SchemaPause } from "./schema-pause.ts";
import { showTableCapMessage } from "./table-cap-message.ts";

export type EditDependencies = {
  session: CoreSession;
  selection: SelectionState;
  /** Whether the diagram can be edited here now (not read-only, not edited in another tab). */
  isEditable: () => boolean;
  /** Why the schema cannot change now though the diagram can (CM-04.7); left out for never. */
  schemaPause?: SchemaPause;
};

/** Whether the schema can be changed here now. */
export function isSchemaEditable(
  dependencies: Pick<EditDependencies, "isEditable" | "schemaPause">,
): boolean {
  return dependencies.isEditable() && (dependencies.schemaPause?.() ?? null) === null;
}

/** Applies the operations as one undo step; returns whether the core took them. */
export async function applyEdit(
  dependencies: EditDependencies,
  label: string,
  operations: Operation[],
  editedTableId?: Id,
  mergeKey: string | null = null,
): Promise<boolean> {
  if (!dependencies.isEditable()) {
    return false;
  }
  const pauseReason = dependencies.schemaPause?.() ?? null;
  if (pauseReason !== null && operations.some(changesSchema)) {
    toast(pauseReason);
    return false;
  }
  try {
    await dependencies.session.apply(label, operations, mergeKey);
    if (editedTableId) {
      dependencies.selection.lastEditedTableId = editedTableId;
    }
    return true;
  } catch (error) {
    if (error instanceof TableCapError) {
      showTableCapMessage(error);
      return false;
    }
    toast.error(messages.tableEditing.notChanged, { description: (error as Error).message });
    return false;
  }
}
