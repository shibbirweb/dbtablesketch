<script lang="ts">
  // The import dialog (IM-01 to IM-04, 11-ui-architecture.md, Dialogs and flows), in the export
  // dialog's style: the source (paste or upload), the format and dialect the core read it as,
  // with an override, what will be imported (counts, warnings and skipped statements with their
  // lines), then the name clash choice. Nothing changes until Import. It renders an `ImportFlow`,
  // so the design preview and the real editor show the same dialog.
  import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import type { ImportFlow, ImportSourceKind } from "./import-flow.svelte.ts";
  import { formatsWithDialect, type ImportConflictChoice } from "./import-source.ts";

  type Props = {
    flow: ImportFlow;
    /** The dialects the input can be read as; the one it was read as is always listed. */
    dialects?: readonly Dialect[];
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
  };

  let { flow, dialects = ["mysql", "postgresql"], isOpen, onOpenChange }: Props = $props();
  const labels = editorMessages.importDialog;

  const formats: InputFormat[] = ["dbtablesketch", "sql", "dbml", "rails"];
  /** A Rails file is never read as SQL Server's (IM-10). */
  const formatDialects = $derived(
    flow.format === "rails" ? dialects.filter((dialect) => dialect !== "sqlserver") : dialects,
  );
  /** The dialects offered, with the one the input was read as when the caller leaves it out. */
  const listedDialects = $derived(
    flow.dialect === null || formatDialects.includes(flow.dialect)
      ? formatDialects
      : [...formatDialects, flow.dialect],
  );

  const sourceChoices: { value: ImportSourceKind; label: string; detail: string }[] = [
    { value: "paste", label: labels.paste, detail: labels.pasteDetail },
    { value: "upload", label: labels.upload, detail: labels.uploadDetail },
  ];
  /** The choices speak of tables while only tables clash, else of objects (IM-11.2). */
  const conflictChoices: { value: ImportConflictChoice; label: string; detail: string }[] =
    $derived([
      {
        value: "keep_both",
        label: labels.keepBoth,
        detail: flow.hasOnlyTableConflicts ? labels.keepBothDetail : labels.keepBothObjectsDetail,
      },
      {
        value: "override",
        label: labels.override,
        detail: flow.hasOnlyTableConflicts ? labels.overrideDetail : labels.overrideObjectsDetail,
      },
    ]);

  let fileInput = $state<HTMLInputElement | null>(null);
  let sourceFieldset = $state<HTMLFieldSetElement | null>(null);

  const reading = $derived(flow.reading);
  const hasFormatStep = $derived(flow.format !== null || flow.problem !== null);
  const logEntries = $derived(
    reading
      ? [
          ...reading.warnings.map((warning, index) => ({
            key: `warning-${index}`,
            line: warning.line,
            text: warning.message,
            statement: null,
          })),
          ...reading.skipped.map((skipped, index) => ({
            key: `skipped-${index}`,
            line: skipped.line,
            text: null,
            statement: skipped.statement,
          })),
        ].sort((first, second) => (first.line ?? 0) - (second.line ?? 0))
      : [],
  );

  function chooseFile(event: Event & { currentTarget: HTMLInputElement }) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) {
      void flow.readFile(file);
    }
  }

  function chooseFormat(value: string) {
    const chosenFormat = formats.find((format) => format === value);
    if (chosenFormat !== undefined) {
      void flow.chooseFormat(chosenFormat);
    }
  }

  function chooseDialect(value: string) {
    const chosenDialect = listedDialects.find((listedDialect) => listedDialect === value);
    if (chosenDialect !== undefined) {
      void flow.chooseDialect(chosenDialect);
    }
  }

  async function importReading() {
    if (!flow.reading || !flow.canImport) {
      return;
    }
    // Apply starts the flow over, so the count is kept before it runs.
    const tableCount = flow.reading.stats.tables;
    try {
      await flow.apply();
      toast.success(labels.imported(tableCount));
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
  }
</script>

{#snippet sectionHeading(id: string, text: string)}
  <h3 {id} class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{text}</h3>
{/snippet}

{#snippet lineBadge(line: number | null)}
  {#if line !== null}
    <span
      class="shrink-0 rounded border bg-background px-1.5 py-0.5 font-mono text-xs text-muted-foreground"
    >
      {labels.line(line)}
    </span>
  {/if}
{/snippet}

<Dialog.Root open={isOpen} {onOpenChange}>
  <Dialog.Content
    data-import-dialog
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
    onOpenAutoFocus={(event) => {
      // Focus starts on the source choice, not on the close button.
      event.preventDefault();
      sourceFieldset?.querySelector<HTMLInputElement>("input:checked")?.focus();
    }}
  >
    <Dialog.Header class="border-b p-4 pr-12">
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description}
      </Dialog.Description>
    </Dialog.Header>

    <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
      <section aria-labelledby="import-source-heading" class="flex flex-col gap-2">
        {@render sectionHeading("import-source-heading", labels.sourceStep)}
        <fieldset bind:this={sourceFieldset} class="grid gap-1.5 sm:grid-cols-2">
          <legend class="sr-only">{labels.sourceStep}</legend>
          {#each sourceChoices as sourceChoice (sourceChoice.value)}
            <label
              class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:checked))]:hover:bg-accent"
            >
              <input
                type="radio"
                class="sr-only"
                name="import-source"
                value={sourceChoice.value}
                checked={flow.sourceKind === sourceChoice.value}
                onchange={() => (flow.sourceKind = sourceChoice.value)}
              />
              <span class="font-medium">{sourceChoice.label}</span>
              <span class="text-xs text-muted-foreground">{sourceChoice.detail}</span>
            </label>
          {/each}
        </fieldset>
        {#if flow.sourceKind === "paste"}
          <label class="flex flex-col gap-1.5 text-sm">
            <span class="font-medium">{labels.pasteLabel}</span>
            <textarea
              class="min-h-0 resize-y rounded-md border bg-background px-2.5 py-2 font-mono text-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              rows="8"
              spellcheck="false"
              placeholder={labels.pastePlaceholder}
              bind:value={flow.pastedText}></textarea>
          </label>
          <div class="flex justify-end">
            <Button
              variant="outline"
              size="sm"
              disabled={flow.pastedText.trim() === "" || flow.isReading}
              onclick={() => void flow.readPastedText()}
            >
              {flow.isReading ? labels.reading : labels.read}
            </Button>
          </div>
        {:else}
          <div class="flex flex-wrap items-center gap-2 text-sm">
            <Button
              variant="outline"
              size="sm"
              disabled={flow.isReading}
              onclick={() => fileInput?.click()}
            >
              {labels.chooseFile}
            </Button>
            <input
              bind:this={fileInput}
              type="file"
              class="hidden"
              accept=".sql,.dbml,.rb,.json"
              tabindex="-1"
              aria-hidden="true"
              data-import-file-input
              onchange={chooseFile}
            />
            <span class="truncate text-muted-foreground" data-import-file-name>
              {flow.fileName ?? labels.noFileChosen}
            </span>
          </div>
        {/if}
      </section>

      {#if hasFormatStep}
        <section aria-labelledby="import-format-heading" class="flex flex-col gap-2">
          {@render sectionHeading("import-format-heading", labels.formatStep)}
          <div class="flex flex-wrap gap-4">
            <label class="flex flex-wrap items-center gap-2 text-sm">
              <span>{labels.format}</span>
              <select
                class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                value={flow.format ?? ""}
                disabled={flow.isReading}
                onchange={(event) => chooseFormat(event.currentTarget.value)}
              >
                {#each formats as format (format)}
                  <option value={format}>
                    {labels.formats[format as keyof typeof labels.formats]}
                  </option>
                {/each}
              </select>
            </label>
            {#if flow.format !== null && formatsWithDialect.includes(flow.format)}
              <label class="flex flex-wrap items-center gap-2 text-sm">
                <span>{flow.format === "sql" ? labels.dialect : labels.database}</span>
                <select
                  class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  value={flow.dialect ?? ""}
                  disabled={flow.isReading}
                  onchange={(event) => chooseDialect(event.currentTarget.value)}
                >
                  {#each listedDialects as dialect (dialect)}
                    <option value={dialect}>
                      {labels.dialects[dialect as keyof typeof labels.dialects]}
                    </option>
                  {/each}
                </select>
              </label>
            {/if}
          </div>
        </section>
      {/if}

      {#if hasFormatStep || flow.isReading}
        <section aria-labelledby="import-contents-heading" class="flex flex-col gap-2">
          {@render sectionHeading("import-contents-heading", labels.contentsStep)}
          {#if flow.isReading}
            <p class="text-sm text-muted-foreground" role="status">{labels.reading}</p>
          {:else if flow.problem !== null}
            <p class="text-sm whitespace-pre-line text-destructive" data-import-problem>
              {flow.problem}
            </p>
          {:else if reading}
            <p class="text-sm" data-import-counts>{labels.counts(reading.stats)}</p>
            {#if !flow.canImport}
              <p class="text-sm text-muted-foreground">{labels.nothingToImport}</p>
            {/if}
            {#if logEntries.length > 0}
              <ul
                class="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-md border bg-muted/40 p-2 text-sm"
                data-import-log
              >
                {#each logEntries as entry (entry.key)}
                  <li class="flex min-w-0 items-baseline gap-2">
                    {@render lineBadge(entry.line)}
                    {#if entry.statement !== null}
                      <span class="min-w-0 truncate" title={entry.statement}>
                        {labels.skipped}<span class="font-mono text-xs">{entry.statement}</span>
                      </span>
                    {:else}
                      <span class="min-w-0">{entry.text}</span>
                    {/if}
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="text-sm text-muted-foreground">{labels.noLog}</p>
            {/if}
          {/if}
        </section>
      {/if}

      {#if reading && !flow.isReading && flow.hasConflicts}
        <section aria-labelledby="import-conflicts-heading" class="flex flex-col gap-2">
          {@render sectionHeading("import-conflicts-heading", labels.conflictsStep)}
          {#if reading.conflicts.length > 0}
            <p class="text-sm" data-import-conflicts>{labels.existingTables(reading.conflicts)}</p>
          {/if}
          {#if reading.conflicting_groups.length > 0}
            <p class="text-sm" data-import-conflicting-groups>
              {labels.existingGroups(reading.conflicting_groups)}
            </p>
          {/if}
          {#if reading.conflicting_enums.length > 0}
            <p class="text-sm" data-import-conflicting-enums>
              {labels.existingEnums(reading.conflicting_enums)}
            </p>
          {/if}
          <fieldset class="grid gap-1.5 sm:grid-cols-2">
            <legend class="sr-only">{labels.conflictsStep}</legend>
            {#each conflictChoices as conflictChoice (conflictChoice.value)}
              <label
                class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:checked))]:hover:bg-accent"
              >
                <input
                  type="radio"
                  class="sr-only"
                  name="import-conflict"
                  value={conflictChoice.value}
                  checked={flow.conflictChoice === conflictChoice.value}
                  onchange={() => (flow.conflictChoice = conflictChoice.value)}
                />
                <span class="font-medium">{conflictChoice.label}</span>
                <span class="text-xs text-muted-foreground">{conflictChoice.detail}</span>
              </label>
            {/each}
          </fieldset>
        </section>
      {/if}
    </div>

    <div class="flex justify-end gap-2 border-t bg-muted/40 p-4">
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props}>{labels.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button disabled={!flow.canImport} onclick={importReading}>{labels.import}</Button>
    </div>
  </Dialog.Content>
</Dialog.Root>
