<script lang="ts">
  // The Schema field of the selected tables (DB-09.1, DB-09.2), shared by the editor and the design
  // preview: the default schema and the diagram's own, New schema with its name field in place, and
  // Rename and Delete for the chosen one. The caller makes each change one undo step and answers
  // with why it was refused, which the field says. Loaded when it is first shown.
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { schemaMessages } from "#lib/i18n/schema-messages.ts";

  import type { ChosenSchema, ListedSchema, SchemaChangeOutcome } from "./schema-field.ts";

  type Props = {
    tableIds: readonly string[];
    /** The dialect's default schema (`public`, `dbo`). */
    defaultName: string;
    /** The diagram's schemas outside the default one. */
    schemas: readonly ListedSchema[];
    chosen: ChosenSchema;
    isDisabled?: boolean;
    onPick: (tableIds: readonly string[], schemaId: string | null) => SchemaChangeOutcome;
    /** Adds a schema and puts the tables in it. */
    onAdd: (tableIds: readonly string[], schemaName: string) => SchemaChangeOutcome;
    onRename: (schemaId: string, schemaName: string) => SchemaChangeOutcome;
    onDelete: (schemaId: string) => SchemaChangeOutcome;
  };

  let {
    tableIds,
    defaultName,
    schemas,
    chosen,
    isDisabled = false,
    onPick,
    onAdd,
    onRename,
    onDelete,
  }: Props = $props();

  const messageId = $props.id();
  const chosenSchema = $derived(
    chosen.kind === "schema" ? schemas.find((schema) => schema.id === chosen.id) : undefined,
  );
  /** The place of the chosen option: the default schema, then the diagram's; -1 for several. */
  const chosenPosition = $derived(
    chosen.kind === "several"
      ? -1
      : schemas.findIndex((schema) => schema.id === chosenSchema?.id) + 1,
  );

  /** What the name field names: a new schema for the tables, or the schema being renamed. */
  type Naming = { tableIds: readonly string[]; schema?: ListedSchema };
  let naming = $state.raw<Naming | null>(null);
  let schemaName = $state("");
  let problem = $state<string | null>(null);
  let isSaving = false;
  let select = $state<HTMLSelectElement | null>(null);
  /** The schema whose deletion is asked about. */
  let schemaToDelete = $state.raw<ListedSchema | null>(null);

  function startNaming(schema?: ListedSchema) {
    problem = null;
    schemaName = schema?.name ?? "";
    naming = { tableIds, schema };
  }

  async function stopNaming(keepsFocus: boolean) {
    naming = null;
    problem = null;
    await tick();
    if (keepsFocus) {
      select?.focus();
    }
  }

  /** Saves the name; an empty or unchanged one closes the field, a refused one keeps it open. */
  async function finishNaming(keepsFocus: boolean) {
    if (!naming || isSaving) {
      return;
    }
    const wantedName = schemaName.trim();
    const { schema } = naming;
    if (wantedName !== "" && wantedName !== schema?.name) {
      isSaving = true;
      problem = schema
        ? await onRename(schema.id, wantedName)
        : await onAdd(naming.tableIds, wantedName);
      isSaving = false;
      if (problem !== null) {
        return;
      }
    }
    await stopNaming(keepsFocus);
  }

  function handleNameKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      void finishNaming(true);
    } else if (event.key === "Escape") {
      event.stopPropagation();
      void stopNaming(true);
    }
  }

  async function pick(field: HTMLSelectElement) {
    const position = Number(field.value);
    problem = await onPick(tableIds, schemas[position - 1]?.id ?? null);
    if (problem !== null) {
      field.value = String(chosenPosition);
    }
  }

  function askToDelete(schema: ListedSchema) {
    if (schema.tableCount > 0) {
      schemaToDelete = schema;
    } else {
      void deleteSchema(schema);
    }
  }

  async function deleteSchema(schema: ListedSchema) {
    schemaToDelete = null;
    problem = await onDelete(schema.id);
    await tick();
    select?.focus();
  }

  const actionClass =
    "inline-flex h-6 items-center gap-1 rounded px-1.5 text-[12px] text-blueprint hover:bg-blueprint-soft focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

<div class="space-y-1" data-schema-field>
  <label class="block space-y-1">
    <span class="text-xs font-medium text-muted-foreground">{schemaMessages.field}</span>
    <select
      bind:this={select}
      class="h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-60"
      value={String(chosenPosition)}
      disabled={isDisabled}
      onchange={(event) => void pick(event.currentTarget)}
    >
      {#if chosenPosition === -1}
        <option value="-1" disabled>{schemaMessages.several}</option>
      {/if}
      <option value="0">{defaultName}</option>
      {#each schemas as schema, position (schema.id)}
        <option value={String(position + 1)}>{schema.name}</option>
      {/each}
    </select>
  </label>

  {#if naming}
    <!-- Focus comes after the button that opened the field has let it go. -->
    <input
      {@attach (input) =>
        void tick().then(() => {
          input.focus();
          input.select();
        })}
      class="h-8 w-full rounded-md border bg-background px-2 font-mono text-sm placeholder:font-sans placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      bind:value={schemaName}
      aria-label={naming.schema
        ? schemaMessages.nameOf(naming.schema.name)
        : schemaMessages.nameOfNew}
      aria-invalid={problem !== null}
      aria-describedby={problem === null ? undefined : messageId}
      placeholder={schemaMessages.namePlaceholder}
      spellcheck="false"
      autocomplete="off"
      onkeydown={handleNameKeyDown}
      onblur={() => void finishNaming(false)}
    />
  {:else if !isDisabled}
    <div class="flex flex-wrap gap-1">
      <button type="button" class={actionClass} onclick={() => startNaming()}>
        <PlusIcon aria-hidden="true" class="size-3" />{schemaMessages.add}
      </button>
      {#if chosenSchema}
        {@const schema = chosenSchema}
        <button
          type="button"
          class={actionClass}
          aria-label={schemaMessages.renameSchema(schema.name)}
          onclick={() => startNaming(schema)}
        >
          <PencilIcon aria-hidden="true" class="size-3" />{schemaMessages.rename}
        </button>
        <button
          type="button"
          class={actionClass}
          aria-label={schemaMessages.deleteSchema(schema.name)}
          onclick={() => askToDelete(schema)}
        >
          <Trash2Icon aria-hidden="true" class="size-3" />{schemaMessages.delete}
        </button>
      {/if}
    </div>
  {/if}
  {#if problem !== null}
    <p id={messageId} role="alert" class="text-xs wrap-anywhere text-destructive">{problem}</p>
  {/if}
</div>

<Dialog.Root
  bind:open={
    () => schemaToDelete !== null,
    (isOpen) => {
      if (!isOpen) {
        schemaToDelete = null;
      }
    }
  }
>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      select?.focus();
    }}
  >
    <Dialog.Header>
      <Dialog.Title class="pr-6 wrap-anywhere">
        {schemaMessages.deleteTitle(schemaToDelete?.name ?? "")}
      </Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {schemaMessages.deleteQuestion(schemaToDelete?.tableCount ?? 0, defaultName)}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props}>{schemaMessages.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button
        variant="destructive"
        onclick={() => {
          if (schemaToDelete) {
            void deleteSchema(schemaToDelete);
          }
        }}
      >
        {schemaMessages.confirmDelete}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
