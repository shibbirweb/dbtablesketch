<script lang="ts">
  // The layout above a diagram's editor and its docs (DC-01.3; editor-host.svelte.ts). Behind the docs
  // the editor keeps its size, scroll positions and view, but the browser neither lays it out nor
  // paints it, and nothing reaches it: not the pointer, the focus or a screen reader.
  import type { Snippet } from "svelte";

  import { page } from "$app/state";

  import { EditorHost, provideEditorHost } from "./editor-host.svelte.ts";

  let { children }: { children: Snippet } = $props();

  const host = provideEditorHost(new EditorHost(() => page));

  $effect(() => host.forgetClosedEditor());
</script>

{#if host.Editor}
  <!-- Transparent too, for browsers that do not know `content-visibility`. -->
  <div
    class={host.isBehindDocs
      ? "fixed inset-0 -z-10 opacity-0 [content-visibility:hidden]"
      : "contents"}
    inert={host.isBehindDocs}
    data-editor-host
  >
    <host.Editor />
  </div>
{/if}
{@render children()}
