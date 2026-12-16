<script lang="ts">
  // Diagram settings (11-ui-architecture.md, Dialogs and flows): the diagram's name, its line
  // notation (RL-10.1, labels or crow's foot, a diagram setting so everyone sees the same ends)
  // and, in server mode, autosave with its interval (DM-05.6), changed through the core as one
  // undo step. Defaults join later.
  import type { RelationshipStyle } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import type { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";

  type Props = {
    controller: DiagramStorageController;
    isOpen: boolean;
    onClose: () => void;
    /** Server mode: autosave is a setting of the diagram, shown here (DM-05.6). */
    isOnServer?: boolean;
  };

  let { controller, isOpen, onClose, isOnServer = false }: Props = $props();
  const labels = messages.diagramSettings;
  /** The autosave intervals offered, in seconds (DM-05.6); 20 is a new diagram's. */
  const autosaveIntervals = [20, 60, 300];

  // Starts from the current name each time the dialog opens; typing changes it.
  let diagramName = $derived(isOpen ? controller.diagramName : "");
  let relationshipStyle = $derived<RelationshipStyle>(
    isOpen ? controller.relationshipStyle : "labels",
  );
  let isAutosaveOn = $derived(isOpen && controller.autosaveSeconds !== null);
  let autosaveInterval = $derived(isOpen ? (controller.autosaveSeconds ?? 20) : 20);
  /** What Apply stores as `autosave_seconds`: the interval, or null when autosave is off. */
  const chosenAutosaveSeconds = $derived(
    isOnServer ? (isAutosaveOn ? autosaveInterval : null) : controller.autosaveSeconds,
  );
  let isApplying = $state(false);
  const notations: RelationshipStyle[] = ["labels", "crows_foot"];
  const canApply = $derived(
    diagramName.trim() !== "" &&
      (diagramName.trim() !== controller.diagramName ||
        relationshipStyle !== controller.relationshipStyle ||
        chosenAutosaveSeconds !== controller.autosaveSeconds) &&
      !isApplying,
  );

  async function apply(event: SubmitEvent) {
    event.preventDefault();
    if (!canApply) {
      return;
    }
    isApplying = true;
    try {
      await controller.updateSettings(diagramName, relationshipStyle, chosenAutosaveSeconds);
      onClose();
    } catch (error) {
      toast.error(labels.settingsFailed, { description: (error as Error).message });
    } finally {
      isApplying = false;
    }
  }
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onClose();
    }
  }}
>
  <Dialog.Content>
    <form class="grid gap-4" onsubmit={apply}>
      <Dialog.Header>
        <Dialog.Title>{labels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.description}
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
        <legend class="mb-1.5 text-sm font-medium">
          {messages.relationshipEditing.lineNotation}
        </legend>
        <p class="-mt-1 mb-1 text-xs text-muted-foreground">
          {messages.relationshipEditing.lineNotationHint}
        </p>
        <div class="flex gap-4">
          {#each notations as notation (notation)}
            <label class="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="relationship-style"
                value={notation}
                bind:group={relationshipStyle}
                class="accent-(--blueprint)"
              />
              {messages.relationshipEditing.notations[notation]}
            </label>
          {/each}
        </div>
      </fieldset>
      {#if isOnServer}
        <div class="grid gap-1.5">
          <label class="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              bind:checked={isAutosaveOn}
              aria-describedby="autosave-hint"
              class="size-4 shrink-0 accent-(--blueprint)"
            />
            {labels.autosave}
          </label>
          <p id="autosave-hint" class="-mt-1 mb-1 pl-6 text-xs text-muted-foreground">
            {labels.autosaveHint}
          </p>
          {#if isAutosaveOn}
            <div
              class="grid gap-1.5 pl-6"
              role="radiogroup"
              aria-label={labels.autosaveIntervalLabel}
            >
              <span class="text-xs text-muted-foreground">{labels.autosaveIntervalLabel}</span>
              <div class="flex gap-4">
                {#each autosaveIntervals as interval (interval)}
                  <label class="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="autosave-interval"
                      value={interval}
                      bind:group={autosaveInterval}
                      class="accent-(--blueprint)"
                    />
                    {labels.autosaveIntervals[interval]}
                  </label>
                {/each}
              </div>
            </div>
          {/if}
        </div>
      {/if}
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={!canApply}>{labels.apply}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
