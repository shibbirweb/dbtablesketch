<script lang="ts">
  // Diagram settings (DM-05, 11-ui-architecture.md, Dialogs and flows), on both canvases: the
  // diagram's name, description, line notation (RL-10.1), default table color (TB-04.3), default
  // column type (CO-18.2), table comments collapsed, where the code has relationships (CM-13.1) and, in server mode only, autosave with its
  // interval (DM-05.6), and View access where the diagram can be shared (SH-02.5). It renders props only: it keeps its own form from `values` each time it
  // opens and hands every field to `onApply`, which the canvas writes as one undo step, but for
  // View access, which is no part of the document.
  import type { CodeRelationships, RelationshipStyle } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { tableColors, type TableColorName } from "#lib/features/canvas/table-colors.ts";
  import VisibilityChoice from "#lib/features/sharing/visibility-choice.svelte";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import {
    areSettingsValuesEqual,
    columnTypeParamsProblem,
    columnTypeText,
    columnTypeTextParts,
    takesParams,
    type DiagramSettingsColumnType,
    type DiagramSettingsValues,
  } from "./diagram-settings.ts";

  type Props = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    /** The values as the diagram holds them now. */
    values: DiagramSettingsValues;
    /** The dialect's types for the Default column type picker. */
    columnTypes: DiagramSettingsColumnType[];
    /** Server mode: autosave is a setting of the diagram, shown here (DM-05.6). */
    isOnServer: boolean;
    /** Why the place of relationships in the code cannot change now (CM-13.4), else null. */
    codeRelationshipsProblem?: string | null;
    onApply: (values: DiagramSettingsValues) => void;
    isApplying?: boolean;
    /** Why the last Apply failed, shown above the buttons. */
    problem?: string | null;
  };

  let {
    isOpen,
    onOpenChange,
    values,
    columnTypes,
    isOnServer,
    codeRelationshipsProblem = null,
    onApply,
    isApplying = false,
    problem = null,
  }: Props = $props();

  const labels = messages.diagramSettings;
  const notations: RelationshipStyle[] = ["labels", "crows_foot"];
  const codeRelationshipsLabels = editorMessages.codeRelationships;
  const codeRelationshipsChoices: CodeRelationships[] = ["separate", "in_column"];
  /** The autosave intervals offered, in seconds (DM-05.6); 20 is a new diagram's. */
  const autosaveIntervals = [20, 60, 300];

  // The form starts from the diagram's values each time the dialog opens; typing changes it.
  let diagramName = $derived(isOpen ? values.name : "");
  let diagramDescription = $derived(isOpen ? values.description : "");
  let relationshipStyle = $derived<RelationshipStyle>(isOpen ? values.relationshipStyle : "labels");
  let defaultTableColor = $derived<"auto" | TableColorName>(
    isOpen ? values.defaultTableColor : "auto",
  );
  let columnTypeName = $derived(
    isOpen ? columnTypeTextParts(values.defaultColumnType).typeName : "",
  );
  let columnTypeParams = $derived(
    isOpen ? columnTypeTextParts(values.defaultColumnType).params : "",
  );
  let areCommentsCollapsed = $derived(isOpen && values.areCommentsCollapsed);
  let codeRelationships = $derived<CodeRelationships>(
    isOpen ? values.codeRelationships : "separate",
  );
  let isAutosaveOn = $derived(isOpen && values.autosaveSeconds !== null);
  let autosaveInterval = $derived(isOpen ? (values.autosaveSeconds ?? 20) : 20);
  let visibility = $derived(values.visibility);

  /** The dialect's types, with the diagram's own type first when the list does not have it. */
  const offeredColumnTypes = $derived.by(() => {
    const storedTypeName = columnTypeTextParts(values.defaultColumnType).typeName;
    const isListed = columnTypes.some((columnType) => columnType.name === storedTypeName);
    return isListed || storedTypeName === ""
      ? columnTypes
      : [{ name: storedTypeName }, ...columnTypes];
  });
  const chosenColumnType = $derived(
    offeredColumnTypes.find((columnType) => columnType.name === columnTypeName),
  );
  /** The params field shows for a type that takes params, or one that has them already. */
  const isParamsFieldShown = $derived(
    takesParams(chosenColumnType) || columnTypeParams.trim() !== "",
  );

  /** What Apply hands over: every field, autosave kept as it is outside server mode. */
  const chosenValues = $derived<DiagramSettingsValues>({
    name: diagramName.trim(),
    description: diagramDescription,
    relationshipStyle,
    defaultTableColor,
    defaultColumnType: columnTypeText(columnTypeName, columnTypeParams),
    areCommentsCollapsed,
    codeRelationships,
    autosaveSeconds: isOnServer ? (isAutosaveOn ? autosaveInterval : null) : values.autosaveSeconds,
    visibility,
  });
  /**
   * A diagram needs a name (DM-08.3): Apply stays disabled and the field says so, only while open
   * (closing empties the form).
   */
  const isNameBlank = $derived(isOpen && chosenValues.name === "");
  /** Params the chosen type does not allow (DM-05.4, D4): Apply stays disabled and the field says why. */
  const typeParamsProblem = $derived(
    isOpen ? columnTypeParamsProblem(chosenColumnType, columnTypeParams) : null,
  );
  const canApply = $derived(
    chosenValues.name !== "" &&
      typeParamsProblem === null &&
      !areSettingsValuesEqual(chosenValues, values) &&
      !isApplying,
  );

  function chooseColumnType(typeName: string) {
    columnTypeName = typeName;
    const columnType = offeredColumnTypes.find((candidate) => candidate.name === typeName);
    columnTypeParams = columnType?.defaultParams ?? "";
  }

  function apply(event: SubmitEvent) {
    event.preventDefault();
    if (!canApply) {
      return;
    }
    onApply(chosenValues);
  }

  const fieldClass =
    "w-full rounded-md border bg-background px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

<Dialog.Root open={isOpen} {onOpenChange}>
  <Dialog.Content class="max-h-[90vh] overflow-y-auto">
    <form class="grid gap-4" onsubmit={apply}>
      <Dialog.Header>
        <Dialog.Title>{labels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.settingsIntro}
        </Dialog.Description>
      </Dialog.Header>

      <div class="grid gap-1.5">
        <label for="diagram-settings-name" class="text-sm font-medium">{labels.nameLabel}</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          id="diagram-settings-name"
          type="text"
          bind:value={diagramName}
          autofocus
          autocomplete="off"
          spellcheck="false"
          maxlength="200"
          aria-invalid={isNameBlank}
          aria-describedby={isNameBlank
            ? "diagram-settings-name-problem diagram-settings-name-hint"
            : "diagram-settings-name-hint"}
          class="h-9 {fieldClass}"
        />
        {#if isNameBlank}
          <p id="diagram-settings-name-problem" class="text-sm text-destructive" data-name-problem>
            {labels.diagramNeedsName}
          </p>
        {/if}
        <p id="diagram-settings-name-hint" class="text-xs text-muted-foreground">
          {labels.nameHint}
        </p>
      </div>

      <label class="grid gap-1.5">
        <span class="text-sm font-medium">{labels.descriptionLabel}</span>
        <textarea
          bind:value={diagramDescription}
          rows="3"
          class="max-h-28 min-h-14 resize-y py-2 {fieldClass}"></textarea>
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

      <fieldset class="grid gap-1.5">
        <legend class="mb-1.5 text-sm font-medium">{labels.defaultTableColor}</legend>
        <p class="-mt-1 mb-1 text-xs text-muted-foreground">{labels.defaultTableColorHint}</p>
        <div class="flex flex-wrap gap-1.5">
          <label
            class="relative flex h-7 cursor-pointer items-center justify-center rounded-md border px-2 text-xs has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
          >
            <input
              type="radio"
              name="default-table-color"
              value="auto"
              bind:group={defaultTableColor}
              class="sr-only"
            />
            {labels.autoTableColor}
          </label>
          {#each tableColors as color (color.name)}
            <label
              class="relative flex size-7 cursor-pointer items-center justify-center rounded-md border has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input
                type="radio"
                name="default-table-color"
                value={color.name}
                bind:group={defaultTableColor}
                class="sr-only"
              />
              <span class="sr-only">{messages.tableColors[color.name]}</span>
              <span
                aria-hidden="true"
                class="size-4 rounded-[3px]"
                style="background: var(--table-{color.name});"
              ></span>
            </label>
          {/each}
        </div>
      </fieldset>

      <div class="grid gap-1.5">
        <label for="diagram-settings-column-type" class="text-sm font-medium">
          {labels.defaultColumnType}
        </label>
        <p id="diagram-settings-column-type-hint" class="-mt-1 mb-1 text-xs text-muted-foreground">
          {labels.defaultColumnTypeHint}
        </p>
        <div class="flex gap-2">
          <select
            id="diagram-settings-column-type"
            aria-describedby="diagram-settings-column-type-hint"
            value={columnTypeName}
            onchange={(event) => chooseColumnType(event.currentTarget.value)}
            class="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {#each offeredColumnTypes as columnType (columnType.name)}
              <option value={columnType.name}>{columnType.name}</option>
            {/each}
          </select>
          {#if isParamsFieldShown}
            <input
              type="text"
              bind:value={columnTypeParams}
              autocomplete="off"
              spellcheck="false"
              placeholder={labels.defaultColumnTypeParams}
              aria-label={labels.defaultColumnTypeParamsLabel}
              aria-invalid={typeParamsProblem !== null}
              aria-describedby={typeParamsProblem !== null
                ? "diagram-settings-type-problem"
                : undefined}
              class="h-9 w-28 font-mono {fieldClass}"
            />
          {/if}
        </div>
        {#if typeParamsProblem}
          <p id="diagram-settings-type-problem" class="text-sm text-destructive" data-type-problem>
            {typeParamsProblem}
          </p>
        {/if}
      </div>

      <div class="grid gap-1.5">
        <label class="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            role="switch"
            bind:checked={areCommentsCollapsed}
            aria-describedby="diagram-settings-comments-hint"
            class="size-4 shrink-0 accent-(--blueprint)"
          />
          {labels.commentsCollapsed}
        </label>
        <p id="diagram-settings-comments-hint" class="-mt-1 pl-6 text-xs text-muted-foreground">
          {labels.commentsCollapsedHint}
        </p>
      </div>

      <fieldset
        class="grid min-w-0 gap-1.5"
        disabled={codeRelationshipsProblem !== null}
        aria-describedby={codeRelationshipsProblem !== null
          ? "diagram-settings-code-problem diagram-settings-code-hint"
          : "diagram-settings-code-hint"}
      >
        <legend class="mb-1.5 text-sm font-medium">{codeRelationshipsLabels.label}</legend>
        <p id="diagram-settings-code-hint" class="-mt-1 mb-1 text-xs text-muted-foreground">
          {codeRelationshipsLabels.hint}
        </p>
        {#each codeRelationshipsChoices as choice (choice)}
          <label class="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="code-relationships"
              value={choice}
              bind:group={codeRelationships}
              aria-labelledby="code-relationships-{choice}"
              aria-describedby="code-relationships-{choice}-example"
              class="mt-1 shrink-0 accent-(--blueprint)"
            />
            <span class="grid min-w-0 gap-0.5">
              <span id="code-relationships-{choice}">
                {codeRelationshipsLabels.choices[choice].name}
              </span>
              <code
                id="code-relationships-{choice}-example"
                class="font-mono text-xs wrap-anywhere text-muted-foreground"
              >
                {codeRelationshipsLabels.choices[choice].example}
              </code>
            </span>
          </label>
        {/each}
        {#if codeRelationshipsProblem !== null}
          <p id="diagram-settings-code-problem" class="text-sm" data-code-relationships-problem>
            {codeRelationshipsProblem}
          </p>
        {/if}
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

      {#if visibility !== undefined}
        <VisibilityChoice
          label={shareMessages.viewAccess}
          hint={shareMessages.viewAccessHint}
          {visibility}
          onChoose={(chosenVisibility) => (visibility = chosenVisibility)}
        />
      {/if}

      {#if problem}
        <p role="alert" class="text-sm text-destructive">{problem}</p>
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
