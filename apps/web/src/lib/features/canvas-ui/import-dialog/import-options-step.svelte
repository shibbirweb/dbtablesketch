<script lang="ts">
  // The import dialog's second step: the format and dialect the input was read as, with their
  // overrides (IM-02.1), and the name clash choice when there are clashes (IM-03.1, IM-14.3). A
  // changed format or dialect reads the input again; one that fails says so here, with the
  // choices still there to change back.
  import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import ImportChoice from "./import-choice.svelte";
  import type { ImportFlow } from "./import-flow.svelte.ts";
  import ImportGithubLocation from "./import-github-location.svelte";
  import { formatsWithDialect, type ImportConflictChoice } from "./import-source.ts";

  type Props = {
    flow: ImportFlow;
    dialects: readonly Dialect[];
  };

  let { flow, dialects }: Props = $props();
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
</script>

{#snippet sectionHeading(id: string, text: string)}
  <h3 {id} class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{text}</h3>
{/snippet}

<ImportGithubLocation {flow} />
{#if flow.sourceKind === "upload" && flow.fileName !== null}
  <p class="shrink-0 truncate text-sm font-medium" data-import-file-name>{flow.fileName}</p>
{/if}
{#if flow.format === null}
  <p class="text-sm text-muted-foreground">{labels.reading}</p>
{:else}
  <section aria-labelledby="import-format-heading" class="flex flex-col gap-2">
    {@render sectionHeading("import-format-heading", labels.formatHeading)}
    <div class="flex flex-wrap gap-4">
      <label class="flex flex-wrap items-center gap-2 text-sm">
        <span>{labels.format}</span>
        <select
          class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          value={flow.format}
          onchange={(event) => chooseFormat(event.currentTarget.value)}
        >
          {#each formats as format (format)}
            <option value={format}>
              {labels.formats[format as keyof typeof labels.formats]}
            </option>
          {/each}
        </select>
      </label>
      {#if formatsWithDialect.includes(flow.format)}
        <label class="flex flex-wrap items-center gap-2 text-sm">
          <span>{flow.format === "sql" ? labels.dialect : labels.database}</span>
          <select
            class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            value={flow.dialect ?? ""}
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
    {#if flow.stepProblem !== null}
      <p class="text-sm whitespace-pre-line text-destructive" role="alert" data-import-problem>
        {flow.stepProblem}
      </p>
    {/if}
  </section>
{/if}

{#if flow.reading && flow.hasConflicts}
  <section aria-labelledby="import-conflicts-heading" class="flex flex-col gap-2">
    {@render sectionHeading("import-conflicts-heading", labels.conflictsHeading)}
    {#if flow.reading.conflicts.length > 0}
      <p class="text-sm" data-import-conflicts>{labels.existingTables(flow.reading.conflicts)}</p>
    {/if}
    {#if flow.reading.conflicting_groups.length > 0}
      <p class="text-sm" data-import-conflicting-groups>
        {labels.existingGroups(flow.reading.conflicting_groups)}
      </p>
    {/if}
    {#if flow.reading.conflicting_enums.length > 0}
      <p class="text-sm" data-import-conflicting-enums>
        {labels.existingEnums(flow.reading.conflicting_enums)}
      </p>
    {/if}
    <fieldset class="grid gap-1.5 sm:grid-cols-2">
      <legend class="sr-only">{labels.conflictsHeading}</legend>
      {#each conflictChoices as conflictChoice (conflictChoice.value)}
        <ImportChoice
          name="import-conflict"
          value={conflictChoice.value}
          label={conflictChoice.label}
          detail={conflictChoice.detail}
          isChosen={flow.conflictChoice === conflictChoice.value}
          onChoose={() => (flow.conflictChoice = conflictChoice.value)}
        />
      {/each}
    </fieldset>
  </section>
{/if}
