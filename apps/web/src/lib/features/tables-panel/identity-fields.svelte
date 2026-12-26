<script lang="ts">
  // A SQL Server identity column's seed and increment in its attributes row (CO-07.2), shared by
  // the editor and the design preview: `(1,1)`, which opens a field for each. Both are saved
  // together, on Enter or when the fields are left; Escape keeps what there was. A text that is
  // refused stays with the reason beside it.
  import { tick } from "svelte";

  import { identityMessages } from "#lib/i18n/identity-messages.ts";

  import { enteredIdentity, isSameIdentity, type Identity } from "./identity-rules.ts";

  type Props = {
    columnId: string;
    columnName: string;
    identity: Identity;
    isDisabled?: boolean;
    /** Saves both numbers as one undo step; false when they were not taken. */
    onChange: (identity: Identity) => boolean | void | Promise<boolean | void>;
  };

  let { columnId, columnName, identity, isDisabled = false, onChange }: Props = $props();

  let openButton = $state<HTMLButtonElement | null>(null);
  let areFieldsOpen = $state(false);
  let seedText = $state("");
  let incrementText = $state("");
  let refused = $state<{ field: keyof Identity; reason: string } | null>(null);
  let isSaving = false;

  const numbers = $derived(identityMessages.numbers(identity.seed, identity.increment));
  const reasonId = $derived(`identity-reason-${columnId}`);

  function openFields() {
    seedText = String(identity.seed);
    incrementText = String(identity.increment);
    refused = null;
    areFieldsOpen = true;
  }

  async function closeFields(keepsFocus: boolean) {
    areFieldsOpen = false;
    if (keepsFocus) {
      await tick();
      openButton?.focus();
    }
  }

  async function saveFields(keepsFocus: boolean) {
    if (isSaving || !areFieldsOpen) {
      return;
    }
    const entered = enteredIdentity(seedText, incrementText);
    if ("reason" in entered) {
      refused = { field: entered.refusedField, reason: entered.reason };
      return;
    }
    refused = null;
    isSaving = true;
    const isSaved =
      isSameIdentity(entered.identity, identity) || (await onChange(entered.identity)) !== false;
    if (isSaved) {
      await closeFields(keepsFocus);
    }
    isSaving = false;
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      void saveFields(true);
    } else if (event.key === "Escape") {
      event.stopPropagation();
      void closeFields(true);
    }
  }

  const fieldClass =
    "h-6 w-16 rounded border bg-background px-1.5 font-mono text-[12px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none aria-invalid:border-destructive";
</script>

{#snippet numberField(field: keyof Identity)}
  <label class="flex items-center gap-1.5">
    <span class="text-muted-foreground">{identityMessages[field]}</span>
    <input
      {@attach (input) => {
        if (field === "seed") {
          void tick().then(() => {
            input.focus();
            input.select();
          });
        }
      }}
      class={fieldClass}
      bind:value={
        () => (field === "seed" ? seedText : incrementText),
        (text) => {
          if (field === "seed") {
            seedText = text;
          } else {
            incrementText = text;
          }
        }
      }
      aria-invalid={refused?.field === field ? "true" : undefined}
      aria-describedby={refused?.field === field ? reasonId : undefined}
      spellcheck="false"
      autocomplete="off"
    />
  </label>
{/snippet}

{#if areFieldsOpen}
  <!-- The fields handle their own keys; these are for the two together. -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    role="group"
    aria-label={identityMessages.fieldsOf(columnName)}
    class="flex flex-wrap items-center gap-x-2 gap-y-1"
    data-identity-fields={columnId}
    onkeydown={handleKeyDown}
    onfocusout={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        void saveFields(false);
      }
    }}
  >
    {@render numberField("seed")}
    {@render numberField("increment")}
    {#if refused}
      <p id={reasonId} role="alert" class="basis-full text-destructive">{refused.reason}</p>
    {/if}
  </div>
{:else}
  <button
    bind:this={openButton}
    type="button"
    class="h-6 rounded px-1 font-mono text-[12px] text-blueprint hover:bg-blueprint-soft focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-60"
    data-identity-numbers={columnId}
    aria-label={identityMessages.changeOf(numbers, columnName)}
    disabled={isDisabled}
    onclick={openFields}
  >
    {numbers}
  </button>
{/if}
