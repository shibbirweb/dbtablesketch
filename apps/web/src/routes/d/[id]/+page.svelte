<script lang="ts">
  // The editor route (11-ui-architecture.md, Routes). The layout shows the editor, so that it stays
  // open behind the diagram's docs (DC-01.3).
  import { page } from "$app/state";

  import DiagramEditorPage from "#lib/features/shell/diagram-editor-page.svelte";
  import { useEditorHost } from "#lib/features/shell/editor-host.svelte.ts";

  const host = useEditorHost();

  $effect.pre(() => host.show(DiagramEditorPage, page.params.id ?? ""));
</script>
