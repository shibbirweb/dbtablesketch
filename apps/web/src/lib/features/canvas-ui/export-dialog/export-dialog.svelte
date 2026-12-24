<script lang="ts">
  // The export dialog (EX-01, 11-ui-architecture.md, Dialogs and flows): the scope first (whole
  // diagram, selected tables or a group), then the format (EX-11), then that format's options,
  // then Download. Opened from File > Export with a format picked, or with the last format used
  // (Mod+E). It renders props and an `ExportSource`, so the design preview and the real editor
  // share it: the source says what a page can write and writes it.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import {
    exportFileName,
    exportFormatCategories,
    exportFormatsIn,
    findExportFormat,
    isExportFormatId,
    type ExportFormat,
    type ExportFormatId,
  } from "#lib/features/import-export/export-formats.ts";
  import type {
    ExportGroup,
    ExportScope,
    ExportScopeChoice,
    ExportSource,
  } from "./export-source.ts";

  type Props = {
    source: ExportSource;
    diagramName: string;
    tableTotal: number;
    groups: ExportGroup[];
    selectedTableIds: string[];
    formatId: ExportFormatId;
    onChooseFormat: (formatId: ExportFormatId) => void;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
  };
  type Choice = { value: string; label: string; hint?: string };

  let {
    source,
    diagramName,
    tableTotal,
    groups,
    selectedTableIds,
    formatId,
    onChooseFormat,
    isOpen,
    onOpenChange,
  }: Props = $props();

  const labels = editorMessages.exportDialog;

  let scope = $state<ExportScope>("diagram");
  let groupId = $state<string | null>(null);
  // Options are kept while the page is open, so switching formats back and forth loses nothing.
  let includeDropStatements = $state(false);
  let includeComments = $state(true);
  let wrapInTransaction = $state(false);
  let imageQuality = $state("standard");
  let imageScale = $state("standard");
  let imageStyle = $state("onlineDocs");
  let pngBackground = $state("style");
  let svgBackground = $state("transparent");
  let adonisVersion = $state("v5");
  /** True while a file is written, so Download cannot start a second one (images take a moment). */
  let isWriting = $state(false);

  const scaleFactors: Record<string, number> = { standard: 1.25, large: 2 };

  const format = $derived<ExportFormat>(findExportFormat(formatId) ?? exportFormatsIn("sql")[0]!);
  const formatLabel = $derived(labels.formats[formatId]);
  const scopeChoice = $derived<ExportScopeChoice>({ scope, selectedTableIds, groupId });
  /** Tables in the chosen scope. */
  const scopeTableCount = $derived(
    scope === "diagram"
      ? tableTotal
      : scope === "selection"
        ? selectedTableIds.length
        : (groups.find((group) => group.id === groupId)?.tableCount ?? 0),
  );
  const isScopeEmpty = $derived(scopeTableCount === 0);
  const imageSize = $derived(
    format.category === "image" && format.optionsKind !== "svg"
      ? source.imageSize(scopeChoice, scaleFactors[imageScale] ?? 1.25)
      : null,
  );
  const fileName = $derived(exportFileName(diagramName, format));
  const canDownload = $derived(source.canWrite(format) && !isScopeEmpty && !imageSize?.isTooLarge);

  const scopeChoices = $derived<
    { value: ExportScope; label: string; detail: string; isAvailable: boolean }[]
  >([
    {
      value: "diagram",
      label: labels.scopes.diagram,
      detail: labels.tableCount(tableTotal),
      isAvailable: true,
    },
    {
      value: "selection",
      label: labels.scopes.selection,
      detail:
        selectedTableIds.length > 0
          ? labels.tableCount(selectedTableIds.length)
          : labels.noSelection,
      isAvailable: selectedTableIds.length > 0,
    },
    {
      value: "group",
      label: labels.scopes.group,
      detail: groups.length > 0 ? labels.groupCount(groups.length) : labels.noGroups,
      isAvailable: groups.length > 0,
    },
  ]);

  // Each time the dialog opens: a scope that is no longer possible falls back to the whole diagram.
  $effect(() => {
    if (!isOpen) {
      return;
    }
    if (scope === "selection" && selectedTableIds.length === 0) {
      scope = "diagram";
    }
    if (!groups.some((group) => group.id === groupId)) {
      groupId = groups[0]?.id ?? null;
    }
    if (scope === "group" && groupId === null) {
      scope = "diagram";
    }
  });

  $effect(() => {
    if (isOpen) {
      source.prepare();
    }
  });

  function chooseFormat(formatId: string) {
    if (isExportFormatId(formatId)) {
      onChooseFormat(formatId);
    }
  }

  async function download() {
    if (!canDownload || isWriting) {
      return;
    }
    isWriting = true;
    try {
      await source.write({
        format,
        fileName,
        diagramName,
        scope: scopeChoice,
        options: {
          includeDropStatements,
          includeComments,
          wrapInTransaction,
          imageQuality,
          imageScale: scaleFactors[imageScale] ?? 1.25,
          imageStyle,
          pngBackground,
          svgBackground,
          adonisVersion,
        },
      });
      toast(labels.downloaded(fileName));
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      isWriting = false;
    }
  }
</script>

{#snippet sectionHeading(id: string, text: string)}
  <h3 {id} class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{text}</h3>
{/snippet}

{#snippet choiceGroup(
  legend: string,
  name: string,
  choices: Choice[],
  value: string,
  onChange: (value: string) => void,
)}
  <fieldset class="flex flex-col gap-1.5">
    <legend class="mb-1.5 text-sm font-medium">{legend}</legend>
    <div class="flex flex-wrap gap-1.5">
      {#each choices as choice (choice.value)}
        <label
          class="flex cursor-pointer flex-col rounded-md border bg-background px-2.5 py-1.5 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 hover:bg-accent"
        >
          <input
            type="radio"
            class="sr-only"
            {name}
            value={choice.value}
            checked={value === choice.value}
            onchange={() => onChange(choice.value)}
          />
          <span>{choice.label}</span>
          {#if choice.hint}
            <span class="text-xs text-muted-foreground">{choice.hint}</span>
          {/if}
        </label>
      {/each}
    </div>
  </fieldset>
{/snippet}

{#snippet checkbox(label: string, checked: boolean, onChange: (checked: boolean) => void)}
  <label class="flex cursor-pointer items-start gap-2 text-sm">
    <input
      type="checkbox"
      class="mt-0.5 size-4 shrink-0 accent-blueprint"
      {checked}
      onchange={(event) => onChange(event.currentTarget.checked)}
    />
    <span>{label}</span>
  </label>
{/snippet}

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onOpenChange(false);
    }
  }}
>
  <Dialog.Content
    data-export-dialog
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
  >
    <Dialog.Header class="border-b p-4 pr-12">
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description}
      </Dialog.Description>
    </Dialog.Header>

    <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
      <section aria-labelledby="export-scope-heading" class="flex flex-col gap-2">
        {@render sectionHeading("export-scope-heading", labels.scopeStep)}
        <fieldset class="grid gap-1.5 sm:grid-cols-3">
          <legend class="sr-only">{labels.scopeStep}</legend>
          {#each scopeChoices as scopeChoice (scopeChoice.value)}
            <label
              class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:disabled))]:hover:bg-accent"
            >
              <input
                type="radio"
                class="sr-only"
                name="export-scope"
                value={scopeChoice.value}
                checked={scope === scopeChoice.value}
                disabled={!scopeChoice.isAvailable}
                onchange={() => (scope = scopeChoice.value)}
              />
              <span class="font-medium">{scopeChoice.label}</span>
              {#if scopeChoice.detail}
                <span class="text-xs text-muted-foreground">{scopeChoice.detail}</span>
              {/if}
            </label>
          {/each}
        </fieldset>
        {#if scope === "group" && groups.length > 0}
          <label class="flex flex-wrap items-center gap-2 text-sm">
            <span>{labels.groupPicker}</span>
            <select
              class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              value={groupId}
              onchange={(event) => (groupId = event.currentTarget.value)}
            >
              {#each groups as group (group.id)}
                <option value={group.id}>
                  {group.name} ({labels.tableCount(group.tableCount)})
                </option>
              {/each}
            </select>
          </label>
        {/if}
      </section>

      <section aria-labelledby="export-format-heading" class="flex flex-col gap-2">
        {@render sectionHeading("export-format-heading", labels.formatStep)}
        <div class="flex flex-col gap-3">
          {#each exportFormatCategories as category (category)}
            <fieldset class="flex flex-col gap-1.5">
              <legend class="mb-1.5 text-xs font-medium text-muted-foreground">
                {labels.categories[category]}
              </legend>
              <div class="flex flex-wrap gap-1.5">
                {#each exportFormatsIn(category) as categoryFormat (categoryFormat.id)}
                  <label
                    class="cursor-pointer rounded-md border bg-background px-2.5 py-1 text-sm has-checked:border-blueprint has-checked:bg-blueprint has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:checked))]:hover:bg-accent"
                  >
                    <input
                      type="radio"
                      class="sr-only"
                      name="export-format"
                      value={categoryFormat.id}
                      checked={formatId === categoryFormat.id}
                      onchange={() => chooseFormat(categoryFormat.id)}
                    />
                    {labels.formats[categoryFormat.id as keyof typeof labels.formats]}
                  </label>
                {/each}
              </div>
            </fieldset>
          {/each}
        </div>
        <p class="text-sm text-muted-foreground" data-export-format-description>
          {labels.formatDescriptions[formatId]}
        </p>
      </section>

      <section aria-labelledby="export-options-heading" class="flex flex-col gap-3">
        {@render sectionHeading("export-options-heading", labels.optionsStep)}
        {#if format.optionsKind === "sql"}
          <div class="flex flex-col gap-2">
            {@render checkbox(labels.includeComments, includeComments, (checked) => {
              includeComments = checked;
            })}
            {@render checkbox(labels.includeDropStatements, includeDropStatements, (checked) => {
              includeDropStatements = checked;
            })}
            {#if format.hasTransactionalDdl}
              {@render checkbox(labels.wrapInTransaction, wrapInTransaction, (checked) => {
                wrapInTransaction = checked;
              })}
            {/if}
          </div>
        {:else if format.category === "image"}
          {#if format.optionsKind === "lossyImage"}
            {@render choiceGroup(
              labels.quality,
              "export-image-quality",
              [
                { value: "standard", label: labels.qualities.standard },
                { value: "high", label: labels.qualities.high },
              ],
              imageQuality,
              (value) => (imageQuality = value),
            )}
          {/if}
          {#if format.optionsKind !== "svg"}
            {@render choiceGroup(
              labels.scale,
              "export-image-scale",
              [
                { value: "standard", label: labels.scales.standard },
                { value: "large", label: labels.scales.large },
              ],
              imageScale,
              (value) => (imageScale = value),
            )}
          {/if}
          {@render choiceGroup(
            labels.style,
            "export-image-style",
            [
              {
                value: "onlineDocs",
                label: labels.styles.onlineDocs,
                hint: labels.styleHints.onlineDocs,
              },
              { value: "print", label: labels.styles.print, hint: labels.styleHints.print },
            ],
            imageStyle,
            (value) => (imageStyle = value),
          )}
          {#if format.optionsKind === "png"}
            {@render choiceGroup(
              labels.background,
              "export-png-background",
              [
                { value: "style", label: labels.backgrounds.style },
                { value: "transparent", label: labels.backgrounds.transparent },
              ],
              pngBackground,
              (value) => (pngBackground = value),
            )}
          {:else if format.optionsKind === "svg"}
            {@render choiceGroup(
              labels.background,
              "export-svg-background",
              [
                { value: "transparent", label: labels.backgrounds.transparent },
                { value: "white", label: labels.backgrounds.white },
              ],
              svgBackground,
              (value) => (svgBackground = value),
            )}
          {/if}
          {#if imageSize}
            <p
              data-export-image-size
              class={imageSize.isTooLarge
                ? "text-sm text-destructive"
                : "text-sm text-muted-foreground"}
            >
              {labels.imageSize(imageSize.width, imageSize.height)}{#if imageSize.isTooLarge}.
                {labels.imageTooLarge}{/if}
            </p>
          {/if}
        {:else if format.optionsKind === "adonisMigrations"}
          {@render choiceGroup(
            labels.adonisVersion,
            "export-adonis-version",
            [
              { value: "v5", label: labels.adonisVersions.v5 },
              { value: "v4", label: labels.adonisVersions.v4 },
            ],
            adonisVersion,
            (value) => (adonisVersion = value),
          )}
        {:else if format.optionsKind === "laravelMigrations"}
          <p class="text-sm text-muted-foreground">{labels.laravelNote}</p>
        {:else}
          <p class="text-sm text-muted-foreground">{labels.noOptions}</p>
        {/if}
      </section>
    </div>

    <div
      class="flex flex-col gap-3 border-t bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex min-w-0 flex-col gap-1 text-sm">
        <p class="truncate">
          <span class="text-muted-foreground">{labels.fileName}:</span>
          <span class="font-mono" data-export-file-name>{fileName}</span>
        </p>
        <p id="export-download-note" class="text-xs text-muted-foreground">
          {#if isScopeEmpty}
            {labels.emptyScope}
          {:else}
            {source.downloadNote(format, formatLabel)}
          {/if}
        </p>
      </div>
      <!-- The button keeps the focus while a file is written, and its new name is not read out. -->
      <p class="sr-only" role="status">{isWriting ? labels.preparingFile : ""}</p>
      <div class="flex shrink-0 justify-end gap-2">
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button
          class="aria-disabled:cursor-default aria-disabled:opacity-50"
          disabled={!canDownload}
          aria-disabled={isWriting}
          aria-describedby="export-download-note"
          onclick={download}
        >
          {isWriting ? labels.preparingFile : labels.download}
        </Button>
      </div>
    </div>
  </Dialog.Content>
</Dialog.Root>
