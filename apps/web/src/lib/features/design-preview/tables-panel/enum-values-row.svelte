<script lang="ts">
  // An enum column's values, under its row in the Tables list (feature 4). On MySQL the values
  // belong to the column (`enum` or `set`); on PostgreSQL they belong to the named enum type the
  // column uses, whose name is edited here too and whose values every column using it shares.
  // Each change is one undo step. The row itself is shared with the editor
  // (`tables-panel/enum-values-row.svelte`, CO-09.3).
  import {
    PreviewDiagram,
    usePreviewDiagram,
  } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import type { SampleColumn, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import SharedEnumValuesRow from "#lib/features/tables-panel/enum-values-row.svelte";

  type Props = { table: SampleTable; column: SampleColumn };

  let { table, column }: Props = $props();
  const diagram = usePreviewDiagram();

  const namedEnum = $derived(diagram.enumOf(column));
  const values = $derived(diagram.enumValuesOf(column) ?? []);
  const sharedColumnCount = $derived(
    namedEnum
      ? diagram.tables.flatMap((candidate) =>
          candidate.columns.filter((candidateColumn) => candidateColumn.enumId === namedEnum.id),
        ).length
      : 1,
  );

  function saveValues(nextValues: string[]) {
    if (namedEnum) {
      diagram.setEnumValues(namedEnum.id, nextValues);
    } else if (PreviewDiagram.isEnumColumn(column)) {
      diagram.setColumnEnumValues(table.id, column.id, nextValues);
    }
  }
</script>

<SharedEnumValuesRow
  columnId={column.id}
  columnName={column.name}
  {values}
  namedEnum={namedEnum
    ? {
        name: namedEnum.name,
        sharedColumnCount,
        onRename: (name) => diagram.renameEnum(namedEnum.id, name),
      }
    : undefined}
  onValuesChange={saveValues}
/>
