<script lang="ts">
  // The attributes toggle on a column row in the Tables list (CO-04.2), shared by the editor and
  // the design preview: one click opens or closes the attributes row; it is lit while the column
  // has any attribute, and its tooltip lists them.
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    columnId: string;
    columnName: string;
    /** The column's attributes as text (`columnAttributeSummary`), empty when it has none. */
    attributeSummary: string;
    isOpen: boolean;
    onToggle: () => void;
  };

  let { columnId, columnName, attributeSummary, isOpen, onToggle }: Props = $props();
  const hasAttributes = $derived(attributeSummary !== "");
</script>

<button
  type="button"
  class="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none {hasAttributes
    ? 'text-blueprint!'
    : ''}"
  aria-pressed={isOpen}
  aria-label={messages.columnAttributes.toggleOf(columnName)}
  title={hasAttributes
    ? messages.columnAttributes.summary(attributeSummary)
    : messages.columnAttributes.open}
  data-column-attributes-toggle={columnId}
  onclick={onToggle}
>
  <SlidersHorizontalIcon aria-hidden="true" class="size-3.5" />
</button>
