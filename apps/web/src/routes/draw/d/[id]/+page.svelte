<script lang="ts">
  // The editor on a playground diagram (PG-01.1), shown by the layout as the main editor is.
  import { page } from "$app/state";

  import { isServerMode } from "#lib/app-info.ts";
  import DiagramEditorPage from "#lib/features/shell/diagram-editor-page.svelte";
  import { useEditorHost } from "#lib/features/shell/editor-host.svelte.ts";

  const host = useEditorHost();

  if (isServerMode) {
    $effect.pre(() => host.show(DiagramEditorPage, page.params.id ?? ""));
  }
</script>
