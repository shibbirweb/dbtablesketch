<script lang="ts">
  // Edit on a dashboard card (DM-08.1): the diagram's name and description, filled from the card
  // each time it opens. Save stays disabled while the name is empty after trimming, and the field
  // says why (DM-08.3). A save that fails keeps the dialog open with the reason: a diagram changed
  // elsewhere gets its own message (DM-08.2). Open while `diagram` is set; the look is the static
  // list's rename dialog.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { Input } from "@dbtablesketch/ui/components/ui/input/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
  import { storageProblemOf } from "#lib/storage/storage-adapter.ts";

  type Props = {
    diagram: DashboardDiagram | null;
    onClose: () => void;
    /** Saves both; throws the storage's error, which the dialog shows. */
    onSave: (diagramName: string, description: string) => Promise<void>;
  };

  let { diagram, onClose, onSave }: Props = $props();
  const labels = messages.dashboard.editDialog;
  const nameId = $props.id();

  // Each starts as the card's value whenever the dialog opens for a diagram; typing changes it.
  let diagramName = $derived(diagram?.name ?? "");
  let description = $derived(diagram?.description ?? "");
  let saveProblem = $derived.by((): string | null => {
    void diagram;
    return null;
  });
  let isSaving = $state(false);

  const isNameBlank = $derived(diagramName.trim() === "");
  const canSave = $derived(diagram !== null && !isNameBlank && !isSaving);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!canSave) {
      return;
    }
    isSaving = true;
    saveProblem = null;
    try {
      await onSave(diagramName, description);
    } catch (error) {
      const problem = storageProblemOf(error);
      saveProblem =
        problem === "conflict" ? labels.conflict : describeStorageProblem(problem, true);
    } finally {
      isSaving = false;
    }
  }
</script>

<Dialog.Root
  open={diagram !== null}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      onClose();
    }
  }}
>
  <Dialog.Content data-edit-diagram-dialog>
    <form class="grid gap-4" onsubmit={save}>
      <Dialog.Header>
        <Dialog.Title>{labels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.description}
        </Dialog.Description>
      </Dialog.Header>
      <div class="grid gap-1.5">
        <Label for="{nameId}-name">{labels.nameLabel}</Label>
        <Input
          id="{nameId}-name"
          bind:value={diagramName}
          autofocus
          autocomplete="off"
          spellcheck="false"
          maxlength={200}
          aria-invalid={isNameBlank}
          aria-describedby={isNameBlank ? `${nameId}-name-problem` : undefined}
          data-edit-diagram-name
        />
        {#if isNameBlank}
          <p id="{nameId}-name-problem" class="text-sm text-destructive" data-name-problem>
            {labels.nameRequired}
          </p>
        {/if}
      </div>
      <div class="grid gap-1.5">
        <Label for="{nameId}-description">{labels.descriptionLabel}</Label>
        <!-- The UI package has no textarea: a native one with the Input component's classes. -->
        <textarea
          id="{nameId}-description"
          bind:value={description}
          rows="3"
          class="w-full min-w-0 resize-y rounded-md border border-input bg-background px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30"
          data-edit-diagram-description></textarea>
      </div>
      {#if saveProblem}
        <div
          class="rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive"
          role="alert"
          data-edit-diagram-problem
        >
          {saveProblem}
        </div>
      {/if}
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={!canSave}>{labels.save}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
