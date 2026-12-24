<script lang="ts">
  // The SQL formatter (TL-01): the SQL and the formatted SQL side by side, one above the other on a
  // narrow screen, with the database and the options above them. The app and the design preview
  // render it.
  import { onDestroy, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";

  import SqlFormatterOptions from "./sql-formatter-options.svelte";
  import type { SqlFormatterPreferences } from "./sql-formatter-preferences.svelte.ts";
  import {
    offsetOfPlace,
    SqlFormatterState,
    type TextPlace,
  } from "./sql-formatter-state.svelte.ts";
  import { toolDialects, type ToolText } from "./tool-pages.ts";
  import ToolsPageFrame from "./tools-page-frame.svelte";

  type Props = {
    /** The resolved address of the tools list. */
    toolsHref: string;
    /** Starts a core session to format with. */
    startSession: () => Promise<CoreSession>;
    preferences: SqlFormatterPreferences;
    initialText?: string | null;
    /** Opens SQL to diagram with the formatted text; the text as entered is there to come back to. */
    onTurnIntoDiagram: (formatted: ToolText, enteredText: string) => void;
  };

  let {
    toolsHref,
    startSession,
    preferences,
    initialText = null,
    onTurnIntoDiagram,
  }: Props = $props();

  const pageLabels = toolsMessages.pages["sql-formatter"];
  const labels = toolsMessages.sqlFormatter;
  /** How long the button shows Copied. */
  const copiedMilliseconds = 2000;
  const textClass =
    "h-80 w-full resize-y rounded-md border bg-background px-2.5 py-2 font-mono text-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:h-[32rem]";

  const formatter = untrack(
    () => new SqlFormatterState({ startSession, preferences, initialText }),
  );

  let inputElement = $state<HTMLTextAreaElement>();
  let outputElement = $state<HTMLTextAreaElement>();
  let copyResult = $state<"copied" | "by_hand" | null>(null);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  onDestroy(() => {
    clearTimeout(copiedTimer);
    formatter.close();
  });

  function chooseDialect(chosenValue: string) {
    const dialect = toolDialects.find((toolDialect) => toolDialect === chosenValue);
    if (dialect !== undefined) {
      formatter.chooseDialect(dialect);
    }
  }

  async function copyOutput() {
    const output = formatter.newestOutput;
    if (output === null) {
      return;
    }
    clearTimeout(copiedTimer);
    // Emptied first, so copying again is said again.
    copyResult = null;
    try {
      // There is no clipboard on a server without HTTPS, which is a refusal too.
      await navigator.clipboard.writeText(output);
      copyResult = "copied";
      copiedTimer = setTimeout(() => (copyResult = null), copiedMilliseconds);
    } catch {
      copyResult = "by_hand";
      outputElement?.focus();
      outputElement?.select();
    }
  }

  /** The output is no longer selected, so the note about it goes. */
  function forgetCopyByHand() {
    if (copyResult === "by_hand") {
      copyResult = null;
    }
  }

  function turnIntoDiagram() {
    if (formatter.newestOutput !== null) {
      onTurnIntoDiagram(
        { text: formatter.newestOutput, dialect: preferences.dialect },
        formatter.text,
      );
    }
  }

  /** Selects the character at the place in the input. Lines do not wrap, so its line is known. */
  function goToPlace(place: TextPlace) {
    if (inputElement === undefined) {
      return;
    }
    const offset = offsetOfPlace(inputElement.value, place);
    inputElement.setSelectionRange(offset, offset + 1);
    inputElement.focus();
    const lineHeight = Number.parseFloat(getComputedStyle(inputElement).lineHeight);
    inputElement.scrollTop = (place.line - 1) * lineHeight - inputElement.clientHeight / 2;
  }
</script>

<ToolsPageFrame
  title={pageLabels.title}
  line={pageLabels.line}
  metaDescription={pageLabels.metaDescription}
  back={{ href: toolsHref, label: toolsMessages.allTools }}
  isWide
>
  <div class="mt-6 flex flex-col gap-4">
    <label class="flex flex-wrap items-center gap-2 text-sm">
      <span>{toolsMessages.database}</span>
      <select
        class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        value={preferences.dialect}
        onchange={(event) => chooseDialect(event.currentTarget.value)}
      >
        {#each toolDialects as toolDialect (toolDialect)}
          <option value={toolDialect}>{messages.dialectNames[toolDialect]}</option>
        {/each}
      </select>
    </label>
    <SqlFormatterOptions
      options={preferences.options}
      onChange={(changes) => formatter.changeOptions(changes)}
      onReset={() => formatter.resetOptions()}
    />

    <div class="grid gap-4 lg:grid-cols-2">
      <div class="flex min-w-0 flex-col gap-2">
        <label for="sql-formatter-input" class="flex min-h-8 items-center text-sm font-medium"
          >{labels.input}</label
        >
        <textarea
          id="sql-formatter-input"
          class={textClass}
          wrap="off"
          spellcheck="false"
          autocapitalize="off"
          autocomplete="off"
          placeholder={labels.inputPlaceholder}
          data-tool-text
          bind:this={inputElement}
          bind:value={() => formatter.text, (text) => formatter.changeText(text)}></textarea>
      </div>

      <section
        class="flex min-w-0 flex-col gap-2"
        aria-labelledby="sql-formatter-output-heading"
        aria-busy={formatter.isFormatting}
      >
        <div class="flex min-h-8 flex-wrap items-center gap-2">
          <h2 id="sql-formatter-output-heading" class="text-sm font-medium">{labels.output}</h2>
          {#if formatter.isFormatting}
            <span class="text-xs text-muted-foreground" data-is-formatting>{labels.formatting}</span
            >
          {/if}
          <div class="flex flex-wrap gap-2 sm:ml-auto">
            <Button
              variant="outline"
              size="sm"
              disabled={formatter.newestOutput === null}
              onclick={copyOutput}>{copyResult === "copied" ? labels.copied : labels.copy}</Button
            >
            <Button size="sm" disabled={formatter.newestOutput === null} onclick={turnIntoDiagram}
              >{labels.turnIntoDiagram}</Button
            >
          </div>
        </div>
        {#if formatter.problem !== null}
          {@const { message, place } = formatter.problem}
          <div
            class="flex h-80 w-full flex-col items-start gap-3 overflow-auto rounded-md border bg-background px-2.5 py-2 lg:h-[32rem]"
          >
            <p
              class="text-sm wrap-anywhere whitespace-pre-line text-destructive"
              role="alert"
              data-tool-problem
            >
              {message}
            </p>
            {#if place !== null}
              <Button variant="outline" size="sm" onclick={() => goToPlace(place)}
                >{labels.goToPlace(place.line, place.column)}</Button
              >
            {/if}
          </div>
        {:else}
          <textarea
            class="{textClass} {formatter.isFormatting ? 'text-muted-foreground' : ''}"
            wrap="off"
            readonly
            spellcheck="false"
            placeholder={labels.outputPlaceholder}
            aria-labelledby="sql-formatter-output-heading"
            data-sql-output
            onblur={forgetCopyByHand}
            bind:this={outputElement}
            value={formatter.output ?? ""}></textarea>
        {/if}
        <p
          class={copyResult === "by_hand" ? "text-sm text-muted-foreground" : "sr-only"}
          role="status"
          data-copy-status
        >
          {#if copyResult !== null}
            {copyResult === "copied" ? labels.copied : labels.copyByHand}
          {/if}
        </p>
      </section>
    </div>
  </div>
</ToolsPageFrame>
