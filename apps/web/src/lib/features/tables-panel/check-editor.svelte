<script lang="ts">
  // The checks of a table or of one of its columns in the editor (CO-20.1, CO-20.2): each change
  // is a `session.apply` with one core operation, so one undo step (D14).
  import type { Column, Operation, Table } from "@dbtablesketch/core-protocol";

  import { newObjectId } from "#lib/core";
  import { applyEdit } from "#lib/commands/apply-edit.ts";
  import { useColumnActions } from "#lib/commands/column-actions.svelte.ts";
  import { checkMessages } from "#lib/i18n/check-messages.ts";
  import { useCoreSession } from "#lib/state/core-session.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useTableDetails } from "#lib/state/table-details.svelte.ts";

  import CheckList from "./check-list.svelte";

  type Props = {
    table: Table;
    /** The column whose checks these are; the table's own when left out. */
    column?: Column;
    isDraftOpen: boolean;
  };

  let { table, column, isDraftOpen = $bindable() }: Props = $props();

  const actions = useColumnActions();
  const details = useTableDetails();
  const selection = useSelectionState();
  const session = useCoreSession();
  const labels = checkMessages.labels;
  const ownerPath = $derived(column ? `${table.name}.${column.name}` : table.name);

  /** Applies the change and waits for the table's new detail, so the rows show it. */
  async function apply(label: string, operation: Operation): Promise<boolean> {
    const isApplied = await applyEdit(
      { session, selection, isEditable: () => actions.isEditable },
      label,
      [operation],
      table.id,
    );
    if (isApplied) {
      session.announcer.say(label);
      await details.whenFetched(table.id);
    }
    return isApplied;
  }
</script>

<CheckList
  owner={column ? "column" : "table"}
  ownerName={column?.name ?? table.name}
  checks={(column ?? table).checks}
  bind:isDraftOpen
  isDisabled={!actions.isEditable}
  onAdd={(check) =>
    apply(labels.added(ownerPath), {
      op: "check.add",
      parent_id: (column ?? table).id,
      check: { id: newObjectId(), ...check },
    })}
  onChange={(checkId, change) =>
    apply(labels.changed(ownerPath), { op: "check.update", id: checkId, set: change })}
  onDelete={(checkId) => apply(labels.deleted(ownerPath), { op: "check.delete", id: checkId })}
/>
