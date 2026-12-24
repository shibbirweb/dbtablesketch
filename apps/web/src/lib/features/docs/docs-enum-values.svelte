<script lang="ts">
  // The values of an enum, in order.
  import { docsMessages } from "#lib/i18n/docs-messages.ts";

  type Props = { values: readonly string[]; label: string; class?: string };

  let { values, label, class: className = "" }: Props = $props();
</script>

{#if values.length > 0}
  <ol aria-label={label} class="flex flex-wrap gap-1.5 {className}">
    {#each values as value, position (position)}
      <li class="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs wrap-anywhere">
        {value}
      </li>
    {/each}
  </ol>
{:else}
  <p class="text-sm text-muted-foreground {className}">{docsMessages.noValues}</p>
{/if}
