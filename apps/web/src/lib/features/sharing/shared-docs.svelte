<script lang="ts">
  // The docs of a public diagram, open to anyone with its link (DC-06.1) and in an embed (DC-06.3).
  // Nothing in them names the diagram's own address or its owner.
  import FollowedDocs from "#lib/features/docs/followed-docs.svelte";

  import type { ReadSharedDiagram } from "./shared-diagram-session.svelte.ts";
  import SharedDiagramUnopened from "./shared-diagram-unopened.svelte";

  type Props = {
    readDiagram: ReadSharedDiagram;
    /** These docs' overview, resolved. */
    docsAddress: string;
    /** The shared view, resolved; null in an embed. */
    sharedViewAddress: string | null;
    /** The shared docs, resolved, in an embed only. */
    inAppDocsAddress?: string;
  };

  let { readDiagram, docsAddress, sharedViewAddress, inAppDocsAddress }: Props = $props();
</script>

<FollowedDocs {readDiagram} {docsAddress} diagramAddress={sharedViewAddress} {inAppDocsAddress}>
  {#snippet unopened(opened)}<SharedDiagramUnopened {opened} />{/snippet}
</FollowedDocs>
