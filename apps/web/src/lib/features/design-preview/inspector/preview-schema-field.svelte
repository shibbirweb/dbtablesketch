<script lang="ts">
  // The Schema field in the design preview (DB-09.1, DB-09.2), shared with the editor
  // (`inspector/schema-field.svelte`). MySQL has no schemas, so nothing shows there (DB-09.7).
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import SchemaField from "#lib/features/inspector/schema-field.svelte";
  import { chosenSchemaOf } from "#lib/features/inspector/schema-field.ts";

  let { tables }: { tables: readonly SampleTable[] } = $props();
  const diagram = usePreviewDiagram();

  const schemas = $derived(
    diagram.schemas.map((schema) => ({
      ...schema,
      tableCount: diagram.tables.filter((table) => table.schemaId === schema.id).length,
    })),
  );
</script>

{#if diagram.defaultSchemaName !== null}
  <SchemaField
    tableIds={tables.map((table) => table.id)}
    defaultName={diagram.defaultSchemaName}
    {schemas}
    chosen={chosenSchemaOf(
      tables.map((table) => diagram.schemaNameOf(table)),
      schemas,
    ) ?? { kind: "default" }}
    onPick={(tableIds, schemaId) => diagram.setTablesSchema(tableIds, schemaId)}
    onAdd={(tableIds, name) => diagram.addSchema(tableIds, name)}
    onRename={(schemaId, name) => diagram.renameSchema(schemaId, name)}
    onDelete={(schemaId) => diagram.deleteSchema(schemaId)}
  />
{/if}
