<script lang="ts">
  // The tools list (IM-12.4), in both builds; on a server it opens without signing in.
  import { resolve } from "$app/paths";

  import ToolsPage from "#lib/features/tools/tools-page.svelte";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  const place = useDiagramPlace();
</script>

<ToolsPage hrefOf={(pageName) => resolve(`/tools/${pageName}`)} diagramsHref={place.listPath} />
