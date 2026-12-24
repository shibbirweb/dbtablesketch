<script lang="ts">
  // The import dialog (IM-14, IM-01 to IM-04, 11-ui-architecture.md, Dialogs and flows), in the
  // export dialog's style and in three steps: Source, Options and Review. Nothing changes until
  // Import. It renders an `ImportFlow`, so the design preview and the real editor show the same
  // dialog. It is as high on every step, and Enter in a field goes on as Next does.
  import { tick } from "svelte";

  import type { Dialect } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { showTableCapMessage } from "#lib/commands/table-cap-message.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { TableCapError } from "#lib/state/table-cap.ts";

  import { importSteps, type ImportFlow } from "./import-flow.svelte.ts";
  import ImportOptionsStep from "./import-options-step.svelte";
  import ImportReviewStep from "./import-review-step.svelte";
  import ImportSourceStep from "./import-source-step.svelte";
  import ImportStepIndicator from "./import-step-indicator.svelte";

  type Props = {
    flow: ImportFlow;
    /** The open diagram's dialect: the help lists its commands first. */
    diagramDialect: Dialect;
    /** The dialects the input can be read as; the one it was read as is always listed. */
    dialects?: readonly Dialect[];
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
  };

  let {
    flow,
    diagramDialect,
    dialects = ["mysql", "postgresql"],
    isOpen,
    onOpenChange,
  }: Props = $props();
  const labels = editorMessages.importDialog;

  let contentElement = $state<HTMLElement | null>(null);
  let stepElement = $state<HTMLElement | null>(null);
  let backButton = $state<HTMLElement | null>(null);
  let importButton = $state<HTMLElement | null>(null);
  let isImporting = false;

  /** Options opened by a dropped file has no control until the file is read. */
  const hasStepControls = $derived(flow.step !== "options" || flow.format !== null);

  /** Focuses the step's first control (IM-14.6), or the dialog while the step has none. */
  function focusStep() {
    if (flow.step === "review") {
      (flow.canImport ? importButton : backButton)?.focus();
      return;
    }
    const firstControl = stepElement?.querySelector<HTMLElement>("input:checked, select");
    (firstControl ?? contentElement)?.focus();
  }

  $effect(() => {
    if (isOpen && flow.step && hasStepControls) {
      void tick().then(focusStep);
    }
  });

  async function goNext() {
    const hadGithubFiles = flow.githubFiles.length > 0;
    await flow.goNext();
    if (!isOpen || flow.step !== "source") {
      return;
    }
    if (flow.stepProblem !== null) {
      await tick();
      stepElement?.querySelector<HTMLElement>("[data-import-input]")?.focus();
    } else if (!hadGithubFiles && flow.githubFiles.length > 0) {
      // The repository has several schema files: focus goes to the list to pick from (IM-16.2).
      await tick();
      stepElement?.querySelector<HTMLElement>("[data-import-github-files] input")?.focus();
    }
  }

  async function importReading() {
    if (!flow.reading || !flow.canImport || isImporting) {
      return;
    }
    // Apply starts the flow over, so the count is kept before it runs.
    const tableCount = flow.reading.stats.tables;
    isImporting = true;
    try {
      await flow.apply();
      toast.success(labels.imported(tableCount));
      onOpenChange(false);
    } catch (error) {
      if (error instanceof TableCapError) {
        // The dialog closes, since nothing outside an open one can be clicked, Save to account
        // in the message neither.
        onOpenChange(false);
        showTableCapMessage(error);
        return;
      }
      toast.error(problemText(error));
    } finally {
      isImporting = false;
    }
  }

  /** What Next is doing, or null: asking GitHub for a file, or reading the input. */
  const progressText = $derived.by((): string | null => {
    if (flow.isFetching) {
      return labels.github.fetching;
    }
    return flow.isReading ? labels.reading : null;
  });

  function problemText(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  function submitStep(event: SubmitEvent) {
    event.preventDefault();
    void (flow.step === "review" ? importReading() : goNext());
  }
</script>

<Dialog.Root open={isOpen} {onOpenChange}>
  <Dialog.Content
    bind:ref={contentElement}
    data-import-dialog
    class="flex h-[min(36rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
    onOpenAutoFocus={(event) => {
      // Focus starts on the step's first control, not on the close button.
      event.preventDefault();
      focusStep();
    }}
  >
    <Dialog.Header class="border-b p-4 pr-12">
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description}
      </Dialog.Description>
    </Dialog.Header>
    <ImportStepIndicator step={flow.step} />
    <p class="sr-only" aria-live="polite" data-import-step-announcement>
      {labels.stepAnnouncement(
        importSteps.indexOf(flow.step) + 1,
        importSteps.length,
        labels.stepNames[flow.step],
      )}
    </p>
    <p class="sr-only" role="status">{progressText ?? ""}</p>

    <form class="flex min-h-0 flex-1 flex-col" onsubmit={submitStep}>
      <div bind:this={stepElement} class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        {#if flow.step === "source"}
          <ImportSourceStep {flow} {diagramDialect} />
        {:else if flow.step === "options"}
          <ImportOptionsStep {flow} {dialects} />
        {:else}
          <ImportReviewStep {flow} />
        {/if}
      </div>

      <div class="flex justify-end gap-2 border-t bg-muted/40 p-4">
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" class="mr-auto" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        {#if flow.step !== "source"}
          <Button bind:ref={backButton} variant="outline" onclick={() => flow.goBack()}>
            {labels.back}
          </Button>
        {/if}
        {#if flow.step === "review"}
          <Button bind:ref={importButton} type="submit" disabled={!flow.canImport}>
            {labels.import}
          </Button>
        {:else}
          <Button type="submit" disabled={!flow.canGoNext}>
            {progressText ?? labels.next}
          </Button>
        {/if}
      </div>
    </form>
  </Dialog.Content>
</Dialog.Root>
