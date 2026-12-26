<script lang="ts">
  // A column's attributes under its row in the Tables list (feature 13): its default value, auto
  // increment for integer types (an identity column on PostgreSQL and SQL Server, there with its seed
  // and increment, CO-07) and, on MySQL for integer,
  // decimal and float types, unsigned, and its checks (CO-20.1). Each change is one undo step. Opened from the column's ...
  // menu (Attributes). The row itself is shared with the editor
  // (`tables-panel/column-attributes-row.svelte`, CO-04.2).
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { canCount, isNumberType } from "#lib/features/design-preview/preview-dialects.ts";
  import type { SampleColumn, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import SharedColumnAttributesRow from "#lib/features/tables-panel/column-attributes-row.svelte";
  import { callsItIdentity } from "#lib/features/tables-panel/identity-rules.ts";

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
  showsAutoIncrement={canCount(column.type, diagram.dialect)}
  showsUnsigned={canBeUnsigned}
  saysAutoIncrement={!callsItIdentity(diagram.dialect)}
  identity={column.identity ?? null}
  onDefaultValueChange={(defaultValue) =>
    void diagram.setColumnAttributes(table.id, column.id, { defaultValue })}
  onAutoIncrementChange={(isAutoIncrement) =>
    diagram.setColumnAttributes(table.id, column.id, { isAutoIncrement })}
  onIdentityChange={(identity) => diagram.setColumnAttributes(table.id, column.id, { identity })}
  onUnsignedChange={(isUnsigned) =>
    void diagram.setColumnAttributes(table.id, column.id, { isUnsigned })}
  {onClose}
>
  <PreviewChecks {table} {column} bind:isDraftOpen={isCheckDraftOpen} />
</SharedColumnAttributesRow>
