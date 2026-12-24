<script lang="ts">
  // A column's attributes under its row in the Tables list (feature 13): its default value, auto
  // increment for integer types (an identity column on PostgreSQL) and, on MySQL for integer,
  // decimal and float types, unsigned, and its checks (CO-20.1). Each change is one undo step. Opened from the column's ...
  // menu (Attributes). The row itself is shared with the editor
  // (`tables-panel/column-attributes-row.svelte`, CO-04.2).
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { isIntegerType, isNumberType } from "#lib/features/design-preview/preview-dialects.ts";
  import type { SampleColumn, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import SharedColumnAttributesRow from "#lib/features/tables-panel/column-attributes-row.svelte";

  import PreviewChecks from "./preview-checks.svelte";

  type Props = { table: SampleTable; column: SampleColumn; onClose: () => void };

  let { table, column, onClose }: Props = $props();
  const diagram = usePreviewDiagram();
  let isCheckDraftOpen = $state(false);
  const canBeUnsigned = $derived(diagram.dialect === "mysql" && isNumberType(column.type));
</script>

<SharedColumnAttributesRow
  columnId={column.id}
  columnName={column.name}
  defaultValue={column.defaultValue ?? ""}
  isAutoIncrement={Boolean(column.isAutoIncrement)}
  isUnsigned={Boolean(column.isUnsigned)}
  showsAutoIncrement={isIntegerType(column.type)}
  showsUnsigned={canBeUnsigned}
  saysAutoIncrement={diagram.dialect === "mysql"}
  onDefaultValueChange={(defaultValue) =>
    diagram.setColumnAttributes(table.id, column.id, { defaultValue })}
  onAutoIncrementChange={(isAutoIncrement) =>
    diagram.setColumnAttributes(table.id, column.id, { isAutoIncrement })}
  onUnsignedChange={(isUnsigned) =>
    diagram.setColumnAttributes(table.id, column.id, { isUnsigned })}
  {onClose}
>
  <PreviewChecks {table} {column} bind:isDraftOpen={isCheckDraftOpen} />
</SharedColumnAttributesRow>
