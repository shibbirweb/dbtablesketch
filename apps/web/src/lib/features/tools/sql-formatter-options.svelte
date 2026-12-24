<script lang="ts">
  // The SQL formatter's options (TL-01.2): indent, keyword case and width at once, the others
  // behind More options.
  import type { SqlFormatOptions } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { toolsMessages } from "#lib/i18n/tools-messages.ts";

  import {
    isSqlFormatNumber,
    nearestSqlFormatNumber,
    sqlFormatChoices,
    sqlFormatRanges,
    type AllSqlFormatOptions,
    type SqlFormatChoiceName,
    type SqlFormatNumberName,
  } from "./sql-format-options.ts";

  type Props = {
    options: AllSqlFormatOptions;
    onChange: (changes: SqlFormatOptions) => void;
    onReset: () => void;
  };

  let { options, onChange, onReset }: Props = $props();

  const labels = toolsMessages.sqlFormatter;
  const widthHintId = "sql-format-width-hint";
  const fieldClass =
    "h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

  function choose(name: SqlFormatChoiceName, chosenValue: string) {
    const value = sqlFormatChoices[name].find((choice) => choice === chosenValue);
    if (value !== undefined) {
      onChange({ [name]: value });
    }
  }

  function enterNumber(name: SqlFormatNumberName, value: number) {
    if (isSqlFormatNumber(name, value)) {
      onChange({ [name]: value });
    }
  }

  /** Leaving the field brings its number into the range; without a number the last one stays. */
  function leaveNumber(name: SqlFormatNumberName, field: HTMLInputElement) {
    const value = nearestSqlFormatNumber(name, field.valueAsNumber) ?? options[name];
    if (value !== options[name]) {
      onChange({ [name]: value });
    }
    field.value = String(value);
  }
</script>

{#snippet choiceField(name: SqlFormatChoiceName)}
  {@const valueLabels = labels.values[name] as Record<string, string>}
  <label class="flex flex-col gap-1 text-sm">
    <span>{labels.options[name]}</span>
    <select
      class={fieldClass}
      value={options[name]}
      onchange={(event) => choose(name, event.currentTarget.value)}
    >
      {#each sqlFormatChoices[name] as choice (choice)}
        <option value={choice}>{valueLabels[choice]}</option>
      {/each}
    </select>
  </label>
{/snippet}

{#snippet numberField(name: SqlFormatNumberName, hintId?: string)}
  <label class="flex flex-col gap-1 text-sm">
    <span>{labels.options[name]}</span>
    <input
      type="number"
      class={fieldClass}
      min={sqlFormatRanges[name].lowest}
      max={sqlFormatRanges[name].highest}
      step="1"
      value={options[name]}
      aria-describedby={hintId}
      oninput={(event) => enterNumber(name, event.currentTarget.valueAsNumber)}
      onblur={(event) => leaveNumber(name, event.currentTarget)}
    />
  </label>
{/snippet}

<fieldset class="min-w-0 rounded-lg border bg-card p-4">
  <legend class="px-1 text-sm font-medium">{labels.optionsHeading}</legend>
  <div class="grid gap-x-4 gap-y-3 sm:grid-cols-3">
    {@render choiceField("indent")}
    {@render choiceField("keyword_case")}
    {@render numberField("width", widthHintId)}
  </div>
  <p id={widthHintId} class="mt-2 text-xs text-muted-foreground">{labels.widthHint}</p>
  <details class="mt-2">
    <summary
      class="w-fit cursor-pointer rounded-sm text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >{labels.moreOptions}</summary
    >
    <div class="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-3">
      {@render choiceField("style")}
      {@render choiceField("type_case")}
      {@render choiceField("function_case")}
      {@render choiceField("identifier_case")}
      {@render choiceField("logical_operators")}
      {@render choiceField("semicolon")}
      {@render numberField("blank_lines")}
      <label class="flex items-center gap-2 self-end text-sm sm:h-8">
        <input
          type="checkbox"
          class="size-4 accent-primary"
          checked={options.spaces_around_operators}
          onchange={(event) => onChange({ spaces_around_operators: event.currentTarget.checked })}
        />
        <span>{labels.options.spaces_around_operators}</span>
      </label>
    </div>
    <Button variant="outline" size="sm" class="mt-4" onclick={onReset}>{labels.resetOptions}</Button
    >
  </details>
</fieldset>
