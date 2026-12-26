<script lang="ts">
  // A column's attributes row under its row in the Tables list (CO-04.2), shared by the editor
  // and the design preview: the default value, auto increment (an identity column on PostgreSQL
  // and SQL Server, where it has a seed and an increment, CO-07) and unsigned where the caller says
  // the column takes them. The caller saves each change as
  // one undo step. The default saves when the field is left or on Enter.
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import XIcon from "@lucide/svelte/icons/x";
  import type { Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import IdentityFields from "./identity-fields.svelte";
  import type { Identity } from "./identity-rules.ts";

  /** Whether the change was made; nothing means it was. */
  type Outcome = boolean | void | Promise<boolean | void>;

  type Props = {
    columnId: string;
    columnName: string;
    defaultValue: string;
    isAutoIncrement: boolean;
    isUnsigned: boolean;
    /** Whether the row offers auto increment and unsigned for this column. */
    showsAutoIncrement: boolean;
    showsUnsigned: boolean;
    /** Whether it is called auto increment; PostgreSQL and SQL Server make it an identity column. */
    saysAutoIncrement: boolean;
    /** An identity column's seed and increment on SQL Server; null hides them. */
    identity?: Identity | null;
    isDisabled?: boolean;
    onDefaultValueChange: (defaultValue: string) => void;
    onAutoIncrementChange: (isAutoIncrement: boolean) => Outcome;
    onIdentityChange?: (identity: Identity) => Outcome;
    onUnsignedChange: (isUnsigned: boolean) => void;
    onClose: () => void;
    /** The column's checks (CO-20.1), on a line of their own. */
    children?: Snippet;
  };

  let {
    columnId,
    columnName,
    defaultValue,
    isAutoIncrement,
    isUnsigned,
    showsAutoIncrement,
    showsUnsigned,
    saysAutoIncrement,
    identity = null,
    isDisabled = false,
    onDefaultValueChange,
    onAutoIncrementChange,
    onIdentityChange = () => {},
    onUnsignedChange,
    onClose,
    children,
  }: Props = $props();
  const labels = messages.columnAttributes;

  /** Saves the checkbox; one that was refused goes back to what the column has (CO-07.4). */
  async function changeAutoIncrement(checkbox: HTMLInputElement) {
    if ((await onAutoIncrementChange(checkbox.checked)) === false) {
      checkbox.checked = isAutoIncrement;
    }
  }

  const checkboxClass =
    "size-3.5 rounded border accent-(--blueprint) focus-visible:ring-3 focus-visible:ring-ring/40";
</script>

<div
  class="mt-1 mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-dashed bg-background/60 p-1.5 pl-2 text-[12px]"
  data-column-attributes={columnId}
  role="group"
  aria-label={labels.of(columnName)}
>
  <SlidersHorizontalIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
  <label class="flex min-w-36 flex-1 items-center gap-1.5">
    <span class="text-muted-foreground">{labels.defaultValue}</span>
    <input
      class="h-6 min-w-0 flex-1 rounded border bg-background px-1.5 font-mono text-[12px] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
      value={defaultValue}
      placeholder={labels.noDefault}
      spellcheck="false"
      disabled={isDisabled}
      onchange={(event) => onDefaultValueChange(event.currentTarget.value)}
      onkeydown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
    />
  </label>
  {#if showsAutoIncrement}
    <label class="flex items-center gap-1.5">
      <input
        type="checkbox"
        class={checkboxClass}
        checked={isAutoIncrement}
        disabled={isDisabled}
        onchange={(event) => void changeAutoIncrement(event.currentTarget)}
      />
      {saysAutoIncrement ? labels.autoIncrement : labels.identity}
    </label>
    {#if isAutoIncrement && identity}
      <IdentityFields {columnId} {columnName} {identity} {isDisabled} onChange={onIdentityChange} />
    {/if}
  {/if}
  {#if showsUnsigned}
    <label class="flex items-center gap-1.5">
      <input
        type="checkbox"
        class={checkboxClass}
        checked={isUnsigned}
        disabled={isDisabled}
        onchange={(event) => onUnsignedChange(event.currentTarget.checked)}
      />
      {labels.unsigned}
    </label>
  {/if}
  <button
    type="button"
    class="ml-auto flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    aria-label={labels.close}
    onclick={onClose}
  >
    <XIcon aria-hidden="true" class="size-3.5" />
  </button>
  {@render children?.()}
</div>
