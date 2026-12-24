<script lang="ts">
  // The foreign keys of a table, or those that lead to it (DC-02.3). Each reads from the columns
  // that hold the key to the ones they reference, and links to the other table's.
  import type { ReferentialAction } from "@dbtablesketch/core-protocol";

  import { kindLabel } from "#lib/features/canvas-ui/line-label.ts";
  import { docsMessages } from "#lib/i18n/docs-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { docsColumnAddress, docsTableAddress } from "./docs-addresses.ts";
  import { shownDocsName, type DocsRelationship } from "./docs-description.ts";
  import { docsLinkClass } from "./docs-link-class.ts";

  type Props = {
    headingId: string;
    heading: string;
    relationships: readonly DocsRelationship[];
    /** Whether the keys are the other tables' (Referenced by). */
    isReferencedBy?: boolean;
    docsAddress: string;
  };

  let { headingId, heading, relationships, isReferencedBy = false, docsAddress }: Props = $props();

  /** Underlined, since these links stand in a line of text. */
  const linkClass = `${docsLinkClass} underline`;

  const actionText = (action: ReferentialAction | null) =>
    action === null ? messages.referentialDefault : messages.referentialActions[action];

  const detailsOf = ({ kind, name, onDelete, onUpdate }: DocsRelationship) => [
    kindLabel(kind),
    ...(name ? [name] : []),
    docsMessages.onDelete(actionText(onDelete)),
    docsMessages.onUpdate(actionText(onUpdate)),
  ];
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the addresses are given resolved -->
{#snippet otherColumns({ otherTable, otherColumnNames }: DocsRelationship)}
  {#each otherColumnNames as columnName, position (position)}{position === 0 ? "" : ", "}<a
      href={docsColumnAddress(docsAddress, otherTable, columnName)}
      class={linkClass}>{shownDocsName(otherTable)}.{columnName}</a
    >{:else}<a href={docsTableAddress(docsAddress, otherTable)} class={linkClass}
      >{shownDocsName(otherTable)}</a
    >{/each}
{/snippet}

<section aria-labelledby={headingId} class="mt-10">
  <h2 id={headingId} class="text-xl font-semibold tracking-tight">{heading}</h2>
  <ul class="mt-3 divide-y rounded-lg border bg-card">
    {#each relationships as relationship (relationship.id)}
      <li class="px-4 py-2.5" data-docs-relationship={relationship.id}>
        <p class="font-mono text-sm wrap-anywhere">
          {#if isReferencedBy}
            {@render otherColumns(relationship)} → {relationship.columnNames.join(", ")}
          {:else}
            {relationship.columnNames.join(", ")} → {@render otherColumns(relationship)}
          {/if}
        </p>
        <p class="mt-0.5 text-sm wrap-anywhere text-muted-foreground" data-docs-details>
          {detailsOf(relationship).join(" · ")}
        </p>
      </li>
    {/each}
  </ul>
</section>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
