<script lang="ts">
  // A column's row on its table's page (DC-02.1, DC-02.4, DC-04).
  import { docsMessages } from "#lib/i18n/docs-messages.ts";

  import { showOnCanvasAddress } from "#lib/features/shell/show-on-canvas-address.ts";

  import CopyLinkButton from "./copy-link-button.svelte";
  import { docsColumnAddress } from "./docs-addresses.ts";
  import {
    shownDocsName,
    type DocsColumn,
    type DocsColumnReference,
    type DocsTable,
  } from "./docs-description.ts";
  import DocsEnumValues from "./docs-enum-values.svelte";
  import { docsLinkClass } from "./docs-link-class.ts";
  import ShowOnCanvasLink from "./show-on-canvas-link.svelte";

  type Props = {
    table: DocsTable;
    column: DocsColumn;
    docsAddress: string;
    /** Where the diagram's canvas is, resolved; null leaves Show on canvas out. */
    diagramAddress: string | null;
    /** What a link's hash finds; undefined for the second column of one name. */
    elementId: string | undefined;
    /** Whether the link that was opened leads here. */
    isLinked: boolean;
  };

  let { table, column, docsAddress, diagramAddress, elementId, isLinked }: Props = $props();

  const referenceText = ({ table: otherTable, columnName }: DocsColumnReference) =>
    docsMessages.keyTo(`${shownDocsName(otherTable)}.${columnName}`);
  const cellClass = "px-3 py-2";
</script>

<tr
  id={elementId}
  class="group align-top {isLinked ? 'bg-accent' : ''}"
  aria-current={isLinked ? "location" : undefined}
  data-docs-column={column.id}
  data-docs-linked={isLinked ? "" : undefined}
>
  <th
    scope="row"
    class="max-w-64 min-w-32 text-left font-mono font-medium wrap-anywhere {cellClass}"
    >{column.name}</th
  >
  <td class="py-1.5">
    <span class="flex">
      <CopyLinkButton
        address={docsColumnAddress(docsAddress, table, column.name)}
        name={column.name}
      />
      {#if diagramAddress !== null}
        <ShowOnCanvasLink
          address={showOnCanvasAddress(diagramAddress, table.id, column.id)}
          name={column.name}
        />
      {/if}
    </span>
  </td>
  <td class="max-w-64 min-w-28 {cellClass}">
    <span class="font-mono wrap-anywhere" data-docs-type>{column.typeText}</span>
    {#if column.enumValues !== null}
      <DocsEnumValues
        values={column.enumValues}
        label={docsMessages.valuesOf(column.name)}
        class="mt-1.5"
      />
    {/if}
  </td>
  <td class={cellClass}>{column.isNullable ? docsMessages.yes : docsMessages.no}</td>
  <td class="max-w-64 font-mono wrap-anywhere {cellClass}">{column.defaultText ?? ""}</td>
  <td class={cellClass}>
    <span class="flex gap-1.5 font-mono">
      {#if column.isPrimaryKey}
        <span class="text-key">{docsMessages.keys.primary}</span>
      {/if}
      {#if column.isUnique}
        <span>{docsMessages.keys.unique}</span>
      {/if}
      {#each column.references as reference, position (position)}
        <!-- eslint-disable svelte/no-navigation-without-resolve -- the address is given resolved -->
        <a
          href={docsColumnAddress(docsAddress, reference.table, reference.columnName)}
          class={docsLinkClass}
          title={referenceText(reference)}
          >{docsMessages.keys.foreign}<span class="sr-only">&nbsp;{referenceText(reference)}</span
          ></a
        >
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/each}
    </span>
  </td>
  <td class={cellClass}>{column.attributes.join(", ")}</td>
  <td class="min-w-48 wrap-anywhere whitespace-pre-line {cellClass}" data-docs-comment
    >{column.comment}</td
  >
</tr>
