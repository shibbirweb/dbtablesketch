<script lang="ts">
  // The checks of a table or of one of its columns in the design preview (CO-20.1, CO-20.2). The
  // rows are shared with the editor (`tables-panel/check-list.svelte`).
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import type { SampleColumn, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import CheckList from "#lib/features/tables-panel/check-list.svelte";

  type Props = { table: SampleTable; column?: SampleColumn; isDraftOpen: boolean };

  let { table, column, isDraftOpen = $bindable() }: Props = $props();
  const diagram = usePreviewDiagram();
</script>

<CheckList
  owner={column ? "column" : "table"}
  ownerName={column?.name ?? table.name}
  checks={(column ?? table).checks ?? []}
  bind:isDraftOpen
  onAdd={(check) => diagram.addCheck(table.id, column?.id, check)}
  onChange={(checkId, change) => diagram.updateCheck(table.id, column?.id, checkId, change)}
  onDelete={(checkId) => diagram.deleteCheck(table.id, column?.id, checkId)}
/>
