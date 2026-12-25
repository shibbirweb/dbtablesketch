<script lang="ts">
  // The Preferences dialog (PG-11.4, PG-17.2, D6 of the saving plan; CV-25.1): where new diagrams
  // are saved, whether the app asks on the first visit, autosave, and the View section's Optimized
  // view and side of the code editor (CM-01.5). Each change is remembered at once in this browser, so there is no Save button; Done
  // closes. The server build has no save places to choose, so it shows only View (D2 of the
  // canvas-lines-and-detail plan).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import {
    newDiagramPlaceChoices,
    type NewDiagramPlace,
    type SavingPreferences,
  } from "./saving-preferences.svelte.ts";
  import {
    codeEditorSides,
    type CodeEditorSide,
    type ViewPreferences,
  } from "./view-preferences.svelte.ts";

  type Props = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    preferences: SavingPreferences;
    canWriteFiles: boolean;
    viewPreferences: ViewPreferences;
    /** False in the server build: only the View section shows. */
    isSavingShown?: boolean;
  };

  let {
    isOpen,
    onOpenChange,
    preferences,
    canWriteFiles,
    viewPreferences,
    isSavingShown = true,
  }: Props = $props();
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

    <div class="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
      {#if isSavingShown}
        <section aria-labelledby="preferences-saving-heading" class="flex flex-col gap-4">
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
              onchange={(event) =>
                preferences.update({ isAutosaveOn: event.currentTarget.checked })}
            />
            {labels.autosave}
          </label>
        </section>
      {/if}

      <section aria-labelledby="preferences-view-heading" class="flex flex-col gap-4">
        <h3 id="preferences-view-heading" class="text-sm font-semibold">
          {labels.viewHeading}
        </h3>
        <label class="flex cursor-pointer items-start gap-2 text-sm">
          <input
            type="checkbox"
            role="switch"
            aria-labelledby="preferences-optimized-view-label"
            aria-describedby="preferences-optimized-view-help"
            class="mt-0.5 size-4 shrink-0 accent-blueprint"
            checked={viewPreferences.isOptimizedViewOn}
            onchange={(event) => viewPreferences.setOptimizedView(event.currentTarget.checked)}
          />
          <span class="flex flex-col gap-0.5">
            <span id="preferences-optimized-view-label">{labels.optimizedView}</span>
            <span id="preferences-optimized-view-help" class="text-xs text-muted-foreground">
              {labels.optimizedViewHelp}
            </span>
          </span>
        </label>

        <div class="flex flex-col gap-1.5">
          <label for="preferences-code-editor-side" class="text-sm font-medium">
            {labels.codeEditorSide}
          </label>
          <select
            id="preferences-code-editor-side"
            class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            value={viewPreferences.codeEditorSide}
            onchange={(event) =>
              viewPreferences.setCodeEditorSide(event.currentTarget.value as CodeEditorSide)}
          >
            {#each codeEditorSides as side (side)}
              <option value={side}>{labels.codeEditorSides[side]}</option>
            {/each}
          </select>
        </div>
      </section>
    </div>

    <div class="flex shrink-0 justify-end gap-2 border-t bg-muted/40 p-4">
      <Dialog.Close>
        {#snippet child({ props })}
          <Button {...props}>{labels.done}</Button>
        {/snippet}
      </Dialog.Close>
    </div>
  </Dialog.Content>
</Dialog.Root>
