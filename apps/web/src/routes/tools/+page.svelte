<script lang="ts">
  // The tools list (IM-12.4), in both builds; on a server it opens without signing in.
  import { resolve } from "$app/paths";

  import ToolsPage from "#lib/features/tools/tools-page.svelte";
</script>

<ToolsPage hrefOf={(pageName) => resolve(`/tools/${pageName}`)} diagramsHref={resolve("/")} />
