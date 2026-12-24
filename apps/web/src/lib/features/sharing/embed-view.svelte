<script lang="ts">
  // The embed of a public diagram (SH-03.2): the read-only canvas alone in another site's page, with
  // a small bar of its own in place of the canvas's controls and minimap. It follows the owner's
  // saves like the shared view, and asks nothing about who looks at it (SH-03.5). What it would keep
  // in the browser stays in memory (app.html), so it also works where a frame may store nothing.
  import type { ResolvedPathname } from "$app/types";

  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";

  import EmbedBar from "./embed-bar.svelte";
  import SharedDiagramPage from "./shared-diagram-page.svelte";
  import { SharedDiagramSession, type ReadSharedDiagram } from "./shared-diagram-session.svelte.ts";

  type Props = {
    readDiagram: ReadSharedDiagram;
    /** Where Open in DBTableSketch leads. */
    sharedViewAddress: ResolvedPathname;
  };

  let { readDiagram, sharedViewAddress }: Props = $props();

  const opened = new SharedDiagramSession((entityTag) => readDiagram(entityTag));
  const { session } = opened;
</script>

<SharedDiagramPage {opened}>
  <main class="relative flex h-dvh overflow-hidden">
    <h1 class="sr-only" data-testid="shared-diagram-name">{session.diagramName}</h1>
    <ReadOnlyCanvas bind:this={opened.canvas} {session}>
      {#snippet controls()}<EmbedBar {sharedViewAddress} />{/snippet}
    </ReadOnlyCanvas>
  </main>
</SharedDiagramPage>
