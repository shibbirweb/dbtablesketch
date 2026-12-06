<script lang="ts">
  // The Save as dialog (PG-11.1, PG-11.2), in the export dialog's style: the file name, the
  // format (a DBTableSketch diagram, `.dbts.json`) and where the diagram is kept (This device,
  // Browser or Download, D4 and D8 of the saving plan). It renders props, so the design preview
  // and the real editor share it; the page that opens it does the saving.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { untrack } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import { diagramFileExtension, initialSavePlace, type SavePlace } from "./save-places.ts";

  type Props = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    diagramName: string;
    places: SavePlace[];
    lastPlace: SavePlace | null;
    onSave: (choice: { place: SavePlace; fileName: string }) => void;
  };

  let { isOpen, onOpenChange, diagramName, places, lastPlace, onSave }: Props = $props();
  const labels = messages.saveAs;

  // svelte-ignore state_referenced_locally
  let fileName = $state(diagramName);
  // svelte-ignore state_referenced_locally
  let place = $state<SavePlace>(initialSavePlace(places, lastPlace));

  // Each time the dialog opens: the diagram's name and the place used last (PG-11.2).
  $effect.pre(() => {
    if (isOpen) {
      untrack(() => {
        fileName = diagramName;
        place = initialSavePlace(places, lastPlace);
      });
    }
  });

  const hasFileName = $derived(place !== "browser");
  const canSave = $derived(!hasFileName || fileName.trim() !== "");

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (!canSave) {
      return;
    }
    onSave({ place, fileName: fileName.trim() });
  }
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onOpenChange(false);
    }
  }}
>
  <Dialog.Content
    data-save-as-dialog
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
  >
    <form class="flex min-h-0 flex-1 flex-col" onsubmit={save}>
      <Dialog.Header class="border-b p-4 pr-12">
        <Dialog.Title>{labels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.description}
        </Dialog.Description>
      </Dialog.Header>

      <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        {#if hasFileName}
          <div class="flex flex-col gap-1.5">
            <label for="save-as-file-name" class="text-sm font-medium">{labels.fileName}</label>
            <div class="flex items-center gap-1.5">
              <!-- svelte-ignore a11y_autofocus -->
              <input
                id="save-as-file-name"
                type="text"
                bind:value={fileName}
                autofocus
                autocomplete="off"
                spellcheck="false"
                maxlength="200"
                class="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
              />
              <span class="shrink-0 font-mono text-sm text-muted-foreground" data-save-as-extension>
                {diagramFileExtension}
              </span>
            </div>
          </div>
        {/if}

        <div class="flex flex-col gap-1.5">
          <label for="save-as-format" class="text-sm font-medium">{labels.format}</label>
          <select
            id="save-as-format"
            disabled
            class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70"
          >
            <option>{labels.formatDiagram}</option>
          </select>
        </div>

        <fieldset class="flex flex-col gap-1.5">
          <legend class="mb-1.5 text-sm font-medium">{labels.where}</legend>
          <div class="flex flex-wrap gap-1.5">
            {#each places as offeredPlace (offeredPlace)}
              <label
                class="flex flex-1 cursor-pointer flex-col rounded-md border bg-background px-2.5 py-1.5 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 hover:bg-accent"
              >
                <input
                  type="radio"
                  class="sr-only"
                  name="save-place"
                  value={offeredPlace}
                  checked={place === offeredPlace}
                  onchange={() => (place = offeredPlace)}
                />
                <span>{labels.places[offeredPlace]}</span>
                <span class="text-xs text-muted-foreground">{labels.placeHints[offeredPlace]}</span>
              </label>
            {/each}
          </div>
        </fieldset>
      </div>

      <div class="flex shrink-0 justify-end gap-2 border-t bg-muted/40 p-4">
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={!canSave}>{labels.save}</Button>
      </div>
    </form>
  </Dialog.Content>
</Dialog.Root>
