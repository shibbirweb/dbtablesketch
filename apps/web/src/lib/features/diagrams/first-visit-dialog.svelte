<script lang="ts">
  // The first-visit question (PG-11.4, D5 of the saving plan): where new diagrams are saved,
  // This device or Browser, or Decide later, with "Don't ask again". Escape means Decide later.
  // It renders props, so the design preview and the real app share it; the page remembers the
  // answer in SavingPreferences.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { untrack } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import type { NewDiagramPlace } from "./saving-preferences.svelte.ts";

  type ChosenPlace = Exclude<NewDiagramPlace, "later">;

  type Props = {
    isOpen: boolean;
    canWriteFiles: boolean;
    onAnswer: (answer: { place: NewDiagramPlace; isQuestionOff: boolean }) => void;
  };

  let { isOpen, canWriteFiles, onAnswer }: Props = $props();
  const labels = messages.firstVisit;

  const offeredPlaces: ChosenPlace[] = $derived(
    canWriteFiles ? ["device", "browser"] : ["browser"],
  );
  /** The first place offered: This device where files can be written, else Browser. */
  const firstOfferedPlace: ChosenPlace = $derived(canWriteFiles ? "device" : "browser");
  // svelte-ignore state_referenced_locally
  let place = $state<ChosenPlace>(firstOfferedPlace);
  let isQuestionOff = $state(false);

  // Each time the question opens: the first place offered, and the question still on.
  $effect.pre(() => {
    if (isOpen) {
      untrack(() => {
        place = firstOfferedPlace;
        isQuestionOff = false;
      });
    }
  });

  function saveChoice(event: SubmitEvent) {
    event.preventDefault();
    onAnswer({ place, isQuestionOff });
  }
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onAnswer({ place: "later", isQuestionOff });
    }
  }}
>
  <Dialog.Content
    data-first-visit-dialog
    showCloseButton={false}
    interactOutsideBehavior="ignore"
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
  >
    <form class="flex min-h-0 flex-1 flex-col" onsubmit={saveChoice}>
      <Dialog.Header class="border-b p-4">
        <Dialog.Title>{labels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.description}
        </Dialog.Description>
      </Dialog.Header>

      <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <fieldset class="flex flex-col gap-1.5">
          <legend class="sr-only">{labels.title}</legend>
          <div class="flex flex-wrap gap-1.5">
            {#each offeredPlaces as offeredPlace (offeredPlace)}
              <label
                class="flex flex-1 cursor-pointer flex-col rounded-md border bg-background px-2.5 py-1.5 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 hover:bg-accent"
              >
                <input
                  type="radio"
                  class="sr-only"
                  name="first-visit-place"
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

        <label class="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            class="size-4 shrink-0 accent-blueprint"
            checked={isQuestionOff}
            onchange={(event) => (isQuestionOff = event.currentTarget.checked)}
          />
          {labels.dontAskAgain}
        </label>
      </div>

      <div class="flex shrink-0 justify-end gap-2 border-t bg-muted/40 p-4">
        <Button variant="outline" onclick={() => onAnswer({ place: "later", isQuestionOff })}>
          {labels.decideLater}
        </Button>
        <Button type="submit">{labels.saveChoice}</Button>
      </div>
    </form>
  </Dialog.Content>
</Dialog.Root>
