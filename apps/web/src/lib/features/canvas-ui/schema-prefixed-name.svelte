<script lang="ts">
  // A table's name in a list, with its schema before it when it has one to show (DB-09.3): quieter
  // than the name, and cut before the name is when there is no room. A screen reader reads
  // `core.users` as one name.
  type Props = { name: string; schemaName?: string | null; class?: string };

  let { name, schemaName, class: extraClass = "" }: Props = $props();
</script>

{#if schemaName}
  <span class="relative flex min-w-0 {extraClass}">
    <span class="sr-only">{schemaName}.{name}</span>
    <span
      aria-hidden="true"
      class="min-w-0 shrink-9999 truncate font-normal text-muted-foreground"
      data-schema-prefix>{schemaName}.</span
    >
    <span aria-hidden="true" class="truncate">{name}</span>
  </span>
{:else}
  <span class="truncate {extraClass}">{name}</span>
{/if}
