<script lang="ts">
  // The checks of a column, in its attributes row (CO-20.1), or of a table, as a section under its
  // indexes (CO-20.2), shared by the editor and the design preview. Each check has its expression
  // and an optional name, saved when the field is left or on Enter; the caller makes each change
  // one undo step. Add check opens a draft that is added on Enter or when it is left, and dropped
  // when its expression is empty or on Escape. Loaded when it is first shown.
  import PlusIcon from "@lucide/svelte/icons/plus";
  import XIcon from "@lucide/svelte/icons/x";
  import { tick } from "svelte";

  import { checkMessages } from "#lib/i18n/check-messages.ts";

  import {
    enteredName,
    expressionChange,
    nameChange,
    shownExpression,
    type CheckChange,
    type EditableCheck,
  } from "./check-section.ts";

  /** Whether the change was made; nothing means it was. */
  type Outcome = boolean | void | Promise<boolean | void>;

  type Props = {
    owner: "column" | "table";
    ownerName: string;
    checks: readonly EditableCheck[];
    isDraftOpen: boolean;
    isDisabled?: boolean;
    onAdd: (check: Omit<EditableCheck, "id">) => Outcome;
    onChange: (checkId: string, change: CheckChange) => Outcome;
    onDelete: (checkId: string) => Outcome;
  };

  let {
    owner,
    ownerName,
    checks,
    isDraftOpen = $bindable(),
    isDisabled = false,
    onAdd,
    onChange,
    onDelete,
  }: Props = $props();

  let container = $state<HTMLElement | null>(null);
  let addButton = $state<HTMLButtonElement | null>(null);
  let draftExpression = $state("");
  let draftName = $state("");
  let isFinishingDraft = false;

  $effect(() => {
    if (isDraftOpen) {
      draftExpression = "";
      draftName = "";
    }
  });

  /** The table's `...` button, where focus goes when the section is no longer shown. */
  function tableMenuButton(): HTMLElement | null {
    return (
      container?.closest("[data-table-item]")?.querySelector<HTMLElement>("[data-table-menu]") ??
      null
    );
  }

  /** Adds the draft, or drops it when it has no expression; a refused one stays open. */
  async function finishDraft(keepsFocus: boolean) {
    if (isFinishingDraft || !isDraftOpen) {
      return;
    }
    isFinishingDraft = true;
    const menuButton = tableMenuButton();
    const expression = draftExpression.trim();
    const isAdded =
      expression === "" || (await onAdd({ expression, name: enteredName(draftName) })) !== false;
    if (isAdded) {
      isDraftOpen = false;
      await tick();
      if (keepsFocus) {
        (addButton ?? menuButton)?.focus();
      }
    }
    isFinishingDraft = false;
  }

  function dropDraft() {
    draftExpression = "";
    void finishDraft(true);
  }

  function handleDraftKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      dropDraft();
    } else if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      event.stopPropagation();
      void finishDraft(true);
    }
  }

  /** Saves a field's change; the field shows the check's own text again when there is none. */
  async function saveField(
    input: HTMLInputElement,
    checkId: string,
    change: CheckChange | null,
    ownText: string,
  ) {
    if (change === null || (await onChange(checkId, change)) === false) {
      input.value = ownText;
    }
  }

  function handleFieldKeyDown(event: KeyboardEvent, ownText: string) {
    const input = event.currentTarget as HTMLInputElement;
    if (event.key === "Enter") {
      input.blur();
    } else if (event.key === "Escape") {
      input.value = ownText;
    }
  }

  /** Deletes a check, moving focus off its button before the row goes. */
  function deleteCheck(checkId: string) {
    const isSectionLeaving = owner === "table" && checks.length === 1;
    (isSectionLeaving ? tableMenuButton() : addButton)?.focus();
    void onDelete(checkId);
  }

  const fieldClass =
    "h-7 min-w-0 rounded border bg-background px-1.5 font-mono text-[12px] placeholder:font-sans placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-60";
  const deleteClass =
    "flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

{#snippet checkRows()}
  {#if checks.length > 0}
    <ul class="space-y-1" aria-label={checkMessages.sectionOf(ownerName)}>
      {#each checks as check, checkPosition (check.id)}
        {@const checkLabel = checkMessages.checkOf(checkPosition + 1, ownerName)}
        {@const ownExpression = shownExpression(check.expression)}
        <li class="flex items-center gap-1" data-check={check.id}>
          <input
            class="{fieldClass} flex-3"
            value={ownExpression}
            title={check.expression}
            aria-label={checkMessages.expressionOf(checkLabel)}
            spellcheck="false"
            autocomplete="off"
            disabled={isDisabled}
            onchange={(event) => {
              const input = event.currentTarget;
              void saveField(input, check.id, expressionChange(check, input.value), ownExpression);
            }}
            onkeydown={(event) => handleFieldKeyDown(event, ownExpression)}
          />
          <input
            class="{fieldClass} flex-2"
            value={check.name ?? ""}
            placeholder={checkMessages.namePlaceholder}
            aria-label={checkMessages.nameOf(checkLabel)}
            spellcheck="false"
            autocomplete="off"
            disabled={isDisabled}
            onchange={(event) => {
              const input = event.currentTarget;
              void saveField(input, check.id, nameChange(check, input.value), check.name ?? "");
            }}
            onkeydown={(event) => handleFieldKeyDown(event, check.name ?? "")}
          />
          {#if !isDisabled}
            <button
              type="button"
              class={deleteClass}
              aria-label={checkMessages.deleteCheckOf(checkPosition + 1, ownerName)}
              onclick={() => deleteCheck(check.id)}
            >
              <XIcon aria-hidden="true" class="size-3.5" />
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if isDraftOpen}
    {@const draftLabel = checkMessages.newCheckOf(ownerName)}
    <!-- Its fields and button handle their own keys; these two are for the draft as a whole. -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      role="group"
      aria-label={draftLabel}
      class="flex items-center gap-1"
      data-check-draft
      onkeydown={handleDraftKeyDown}
      onfocusout={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          void finishDraft(false);
        }
      }}
    >
      <!-- Focus comes after the menu that may have opened the draft has let it go. -->
      <input
        {@attach (input) => void tick().then(() => input.focus())}
        class="{fieldClass} flex-3"
        bind:value={draftExpression}
        placeholder={checkMessages.expressionPlaceholder}
        aria-label={checkMessages.expressionOf(draftLabel)}
        spellcheck="false"
        autocomplete="off"
      />
      <input
        class="{fieldClass} flex-2"
        bind:value={draftName}
        placeholder={checkMessages.namePlaceholder}
        aria-label={checkMessages.nameOf(draftLabel)}
        spellcheck="false"
        autocomplete="off"
      />
      <!-- Pressing it keeps focus in the draft, so leaving does not add the check first. -->
      <button
        type="button"
        class={deleteClass}
        aria-label={checkMessages.discard}
        onmousedown={(event) => event.preventDefault()}
        onclick={dropDraft}
      >
        <XIcon aria-hidden="true" class="size-3.5" />
      </button>
    </div>
  {:else if !isDisabled}
    <button
      bind:this={addButton}
      type="button"
      class="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[12px] text-blueprint hover:bg-blueprint-soft focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      aria-label={checkMessages.addTo(ownerName)}
      onclick={() => (isDraftOpen = true)}
    >
      <PlusIcon aria-hidden="true" class="size-3" />{checkMessages.add}
    </button>
  {/if}
{/snippet}

{#if owner === "table"}
  <section
    bind:this={container}
    class="mt-3 space-y-1 pr-2 pl-4"
    aria-label={checkMessages.sectionOf(ownerName)}
    data-check-section
  >
    <p class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
      {checkMessages.section}
    </p>
    {@render checkRows()}
  </section>
{:else}
  <div bind:this={container} class="flex min-w-0 basis-full items-start gap-1.5" data-column-checks>
    <span class="leading-6 text-muted-foreground">{checkMessages.field}</span>
    <div class="min-w-0 flex-1 space-y-1">{@render checkRows()}</div>
  </div>
{/if}
