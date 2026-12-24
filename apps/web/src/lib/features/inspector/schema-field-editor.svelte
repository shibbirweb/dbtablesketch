<script lang="ts">
  // The Schema field in the editor (DB-09.1, DB-09.2): the schemas come from the core
  // (`schemas.get`) and each change is one `session.apply`, so one undo step (D14). A dialect
  // without schemas shows nothing (DB-09.7).
  import type { IndexEntry, Operation, RequestResult } from "@dbtablesketch/core-protocol";

  import { useTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { newObjectId } from "#lib/core";
  import { schemaMessages } from "#lib/i18n/schema-messages.ts";
  import { useCoreSession } from "#lib/state/core-session.svelte.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";

  import SchemaField from "./schema-field.svelte";
  import { chosenSchemaOf, type ChosenSchema, type ListedSchema } from "./schema-field.ts";

  let { tables }: { tables: readonly IndexEntry[] } = $props();

  const actions = useTableActions();
  const index = useDiagramIndex();
  const session = useCoreSession();
  const labels = schemaMessages.labels;

  let answer = $state.raw<RequestResult<"schemas.get"> | null>(null);
  /** The last request; an older answer arriving later is dropped. */
  let requestNumber = 0;

  async function load(): Promise<void> {
    const ownNumber = ++requestNumber;
    const found = await session.schemas().catch(() => null);
    if (ownNumber === requestNumber) {
      answer = found;
    }
  }

  $effect(() => {
    void load();
    return session.onChange((change) => {
      if (change.schema_changed) {
        void load();
      }
    });
  });

  const schemas = $derived(
    (answer?.schemas ?? []).map(({ id, name, table_count: tableCount }): ListedSchema => ({
      id,
      name,
      tableCount,
    })),
  );
  /** A rename reaches the index before the list: the field keeps its choice until both agree. */
  let lastChosen: ChosenSchema = { kind: "default" };
  const chosen = $derived.by(() => {
    lastChosen =
      chosenSchemaOf(
        tables.map((table) => table.schema_name),
        schemas,
      ) ?? lastChosen;
    return lastChosen;
  });
  const nameOf = (schemaId: string) => schemas.find(({ id }) => id === schemaId)?.name ?? "";

  /** Applies the change and waits for the new list; resolves to why it was refused. */
  async function apply(label: string, operations: Operation[]): Promise<string | null> {
    if (!actions.isEditable || operations.length === 0) {
      return null;
    }
    try {
      await session.apply(label, operations);
    } catch (error) {
      return (error as Error).message;
    }
    session.announcer.say(label);
    await load();
    return null;
  }

  const moveOperations = (tableIds: readonly string[], schemaId: string | null) =>
    tableIds
      .filter((tableId) => index.get(tableId)?.kind === "table")
      .map((id): Operation => ({ op: "table.update", id, set: { schema_id: schemaId } }));
</script>

{#if answer && answer.default_name !== null}
  {@const defaultName = answer.default_name}
  <SchemaField
    tableIds={tables.map((table) => table.id)}
    {defaultName}
    {schemas}
    {chosen}
    isDisabled={!actions.isEditable}
    onPick={(tableIds, schemaId) =>
      apply(
        labels.moved(
          tableIds.map((tableId) => index.get(tableId)?.name ?? ""),
          schemaId === null ? defaultName : nameOf(schemaId),
        ),
        moveOperations(tableIds, schemaId),
      )}
    onAdd={(tableIds, name) => {
      const id = newObjectId();
      return apply(labels.added(name), [
        { op: "schema.add", schema: { id, name, comment: "" } },
        ...moveOperations(tableIds, id),
      ]);
    }}
    onRename={(id, name) =>
      apply(labels.renamed(nameOf(id), name), [{ op: "schema.update", id, set: { name } }])}
    onDelete={(id) => apply(labels.deleted(nameOf(id)), [{ op: "schema.delete", id }])}
  />
{/if}
