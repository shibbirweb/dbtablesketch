<script lang="ts">
  // The Preferences dialog (PG-11.4, PG-17.2, D6 of the saving plan): where new diagrams are
  // saved, whether the app asks on the first visit, and autosave. Each change is remembered at
  // once in this browser, so there is no Save button; Done closes.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import {
    newDiagramPlaceChoices,
    type NewDiagramPlace,
    type SavingPreferences,
  } from "./saving-preferences.svelte.ts";

  type Props = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    preferences: SavingPreferences;
    canWriteFiles: boolean;
  };

  let { isOpen, onOpenChange, preferences, canWriteFiles }: Props = $props();
  const labels = messages.preferences;

  const placeChoices = $derived(newDiagramPlaceChoices(canWriteFiles));
  /** No place chosen yet reads as Decide each time. */
  const shownPlace: NewDiagramPlace = $derived(preferences.newDiagramPlace ?? "later");

  function choosePlace(place: NewDiagramPlace) {
    preferences.update({ newDiagramPlace: place === "later" ? null : place });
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
    data-preferences-dialog
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
  >
    <Dialog.Header class="border-b p-4 pr-12">
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description}
      </Dialog.Description>
    </Dialog.Header>

    <section
      aria-labelledby="preferences-saving-heading"
      class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
    >
      <h3 id="preferences-saving-heading" class="text-sm font-semibold">
        {labels.savingHeading}
      </h3>

      <div class="flex flex-col gap-1.5">
        <label for="preferences-new-diagram-place" class="text-sm font-medium">
          {labels.newDiagramPlace}
        </label>
        <select
          id="preferences-new-diagram-place"
          class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          value={shownPlace}
          onchange={(event) => choosePlace(event.currentTarget.value as NewDiagramPlace)}
        >
          {#each placeChoices as place (place)}
            <option value={place}>{labels.newDiagramPlaces[place]}</option>
          {/each}
        </select>
      </div>

      <label class="flex cursor-pointer items-start gap-2 text-sm">
        <input
          type="checkbox"
          class="mt-0.5 size-4 shrink-0 accent-blueprint"
          checked={preferences.isFirstVisitQuestionOn}
          onchange={(event) =>
            preferences.update({ isFirstVisitQuestionOn: event.currentTarget.checked })}
        />
        {labels.askOnFirstVisit}
      </label>

      <label class="flex cursor-pointer items-start gap-2 text-sm">
        <input
          type="checkbox"
          class="mt-0.5 size-4 shrink-0 accent-blueprint"
          checked={preferences.isAutosaveOn}
          onchange={(event) => preferences.update({ isAutosaveOn: event.currentTarget.checked })}
        />
        {labels.autosave}
      </label>
    </section>

    <div class="flex shrink-0 justify-end gap-2 border-t bg-muted/40 p-4">
      <Dialog.Close>
        {#snippet child({ props })}
          <Button {...props}>{labels.done}</Button>
        {/snippet}
      </Dialog.Close>
    </div>
  </Dialog.Content>
</Dialog.Root>
