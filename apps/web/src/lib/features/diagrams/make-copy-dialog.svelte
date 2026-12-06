<script module lang="ts">
  import type { ImportConflictChoice } from "#lib/features/canvas-ui/import-dialog/import-source.ts";

  /** A new diagram (DM-04.1), or added into a saved one with a name clash choice (DM-04.2). */
  export type MakeCopyChoice =
    { target: "new" } | { target: "existing"; diagramId: string; onConflict: ImportConflictChoice };
</script>

<script lang="ts">
  // The Make a copy dialog (DM-04.1, DM-04.2): copy into a new diagram, or add into another
  // diagram saved in this browser, where name clashes follow import (IM-03: keep both or
  // override). It renders props, so the design preview and the real editor share it.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { untrack } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import type { SavedDiagramChoice } from "./saved-diagrams-dialog.svelte";

  type CopyTarget = MakeCopyChoice["target"];

  type Props = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    diagramName: string;
    diagrams: SavedDiagramChoice[];
    currentDiagramId: string;
    onMakeCopy: (choice: MakeCopyChoice) => void;
  };

  let { isOpen, onOpenChange, diagramName, diagrams, currentDiagramId, onMakeCopy }: Props =
    $props();
  const labels = messages.makeCopyDialog;

  const otherDiagrams = $derived(diagrams.filter((diagram) => diagram.id !== currentDiagramId));
  const targetChoices: { value: CopyTarget; label: string; detail: string }[] = $derived([
    { value: "new", label: labels.newDiagram, detail: labels.newDiagramHint(diagramName) },
    { value: "existing", label: labels.existingDiagram, detail: labels.existingDiagramHint },
  ]);
  const conflictChoices: { value: ImportConflictChoice; label: string; detail: string }[] = [
    { value: "keep_both", label: labels.keepBoth, detail: labels.keepBothDetail },
    { value: "override", label: labels.override, detail: labels.overrideDetail },
  ];

  let target = $state<CopyTarget>("new");
  let targetDiagramId = $state("");
  let conflictChoice = $state<ImportConflictChoice>("keep_both");

  // Each time the dialog opens: a new diagram, the first other diagram, Keep both.
  $effect.pre(() => {
    if (isOpen) {
      untrack(() => {
        target = "new";
        targetDiagramId = otherDiagrams[0]?.id ?? "";
        conflictChoice = "keep_both";
      });
    }
  });

  // The diagrams arrive after the dialog opens; pick the first one once they do.
  $effect.pre(() => {
    const firstOtherDiagramId = otherDiagrams[0]?.id ?? "";
    untrack(() => {
      if (!otherDiagrams.some((diagram) => diagram.id === targetDiagramId)) {
        targetDiagramId = firstOtherDiagramId;
      }
    });
  });

  const canMakeCopy = $derived(target === "new" || targetDiagramId !== "");

  function makeCopy(event: SubmitEvent) {
    event.preventDefault();
    if (!canMakeCopy) {
      return;
    }
    onMakeCopy(
      target === "new"
        ? { target: "new" }
        : { target: "existing", diagramId: targetDiagramId, onConflict: conflictChoice },
    );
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
    data-make-copy-dialog
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
  >
    <form class="flex min-h-0 flex-1 flex-col" onsubmit={makeCopy}>
      <Dialog.Header class="border-b p-4 pr-12">
        <Dialog.Title>{labels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.description(diagramName)}
        </Dialog.Description>
      </Dialog.Header>

      <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <fieldset class="grid gap-1.5 sm:grid-cols-2">
          <legend class="sr-only">{labels.title}</legend>
          {#each targetChoices as targetChoice (targetChoice.value)}
            {@const isDisabled = targetChoice.value === "existing" && otherDiagrams.length === 0}
            <label
              class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-not-allowed has-disabled:opacity-60 [&:not(:has(:checked))]:hover:bg-accent"
            >
              <input
                type="radio"
                class="sr-only"
                name="copy-target"
                value={targetChoice.value}
                disabled={isDisabled}
                checked={target === targetChoice.value}
                onchange={() => (target = targetChoice.value)}
              />
              <span class="font-medium">{targetChoice.label}</span>
              <span class="text-xs text-muted-foreground">{targetChoice.detail}</span>
            </label>
          {/each}
        </fieldset>

        {#if target === "existing"}
          <div class="flex flex-col gap-1.5">
            <label for="make-copy-diagram" class="text-sm font-medium">{labels.diagram}</label>
            <select
              id="make-copy-diagram"
              class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              bind:value={targetDiagramId}
            >
              {#each otherDiagrams as diagram (diagram.id)}
                <option value={diagram.id}>
                  {diagram.name} ({messages.tableCount(diagram.tableCount)})
                </option>
              {/each}
            </select>
          </div>

          <section aria-labelledby="make-copy-conflicts-heading" class="flex flex-col gap-2">
            <h3 id="make-copy-conflicts-heading" class="text-sm font-medium">
              {labels.conflicts}
            </h3>
            <fieldset class="grid gap-1.5 sm:grid-cols-2">
              <legend class="sr-only">{labels.conflicts}</legend>
              {#each conflictChoices as choice (choice.value)}
                <label
                  class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:checked))]:hover:bg-accent"
                >
                  <input
                    type="radio"
                    class="sr-only"
                    name="copy-conflict"
                    value={choice.value}
                    checked={conflictChoice === choice.value}
                    onchange={() => (conflictChoice = choice.value)}
                  />
                  <span class="font-medium">{choice.label}</span>
                  <span class="text-xs text-muted-foreground">{choice.detail}</span>
                </label>
              {/each}
            </fieldset>
          </section>
        {/if}
      </div>

      <div class="flex shrink-0 justify-end gap-2 border-t bg-muted/40 p-4">
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={!canMakeCopy}>{labels.makeCopy}</Button>
      </div>
    </form>
  </Dialog.Content>
</Dialog.Root>
