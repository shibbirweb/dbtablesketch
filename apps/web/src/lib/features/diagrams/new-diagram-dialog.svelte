<script lang="ts">
  // New diagram from the list (DB-01.1): a name and a dialect, MySQL by default. The description
  // says where the diagram will be saved (PG-11.4).
  import type { Dialect } from "@dbtablesketch/core-protocol";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import { newDiagramDialects } from "./create-new-diagram.ts";
  import type { NewDiagramPlace } from "./saving-preferences.svelte.ts";

  type Props = {
    isOpen: boolean;
    onClose: () => void;
    onCreate: (diagramName: string, dialect: Dialect) => Promise<void>;
    /** Where new diagrams are saved; null (not chosen yet) reads as Decide later. */
    newDiagramPlace: NewDiagramPlace | null;
  };

  let { isOpen, onClose, onCreate, newDiagramPlace }: Props = $props();
  const labels = messages.newDiagramDialog;

  // Starts fresh each time the dialog opens; typing and picking change it.
  let diagramName = $derived(isOpen ? labels.defaultName : "");
  let dialect = $derived.by<Dialect>(() => {
    // Reading isOpen resets the choice to the default each time the dialog opens.
    void isOpen;
    return newDiagramDialects[0];
  });
  let isCreating = $state(false);
  const canCreate = $derived(diagramName.trim() !== "" && !isCreating);

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!canCreate) {
      return;
    }
    isCreating = true;
    try {
      await onCreate(diagramName, dialect);
    } finally {
      isCreating = false;
    }
  }
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(isOpenNow) => {
    if (!isOpenNow) {
      onClose();
    }
  }}
>
  <Dialog.Content>
    <form class="grid gap-4" onsubmit={create}>
      <Dialog.Header>
        <Dialog.Title>{labels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.descriptions[newDiagramPlace ?? "later"]}
        </Dialog.Description>
      </Dialog.Header>
      <label class="grid gap-1.5">
        <span class="text-sm font-medium">{labels.nameLabel}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="text"
          bind:value={diagramName}
          autofocus
          autocomplete="off"
          spellcheck="false"
          maxlength="200"
          class="h-9 w-full rounded-md border bg-background px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        />
      </label>
      <fieldset class="grid gap-1.5">
        <legend class="mb-1.5 text-sm font-medium">{labels.dialectLabel}</legend>
        <div class="flex flex-wrap gap-2">
          {#each newDiagramDialects as dialectChoice (dialectChoice)}
            <label
              class="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input
                type="radio"
                name="dialect"
                value={dialectChoice}
                bind:group={dialect}
                class="accent-blueprint"
              />
              {messages.dialectNames[dialectChoice]}
            </label>
          {/each}
        </div>
      </fieldset>
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={!canCreate}>{labels.create}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
