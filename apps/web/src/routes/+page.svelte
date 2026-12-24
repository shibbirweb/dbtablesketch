<script lang="ts">
  // The start page (11-ui-architecture.md, Routes): the diagrams saved in this browser in the
  // static build (PG-08), the signed-in user's dashboard in the server build (DM-01). Which one is a
  // question of the build, so each build has the code of its own page only.
  import { isServerMode } from "#lib/app-info.ts";
  import BrowserDiagramList from "#lib/features/diagrams/browser-diagram-list.svelte";
  import { ServerStorage } from "#lib/storage/server-storage.ts";
  import { useAppStorage } from "#lib/storage/storage-context.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const storage = useAppStorage();
  // Server mode's storage is always ServerStorage (createServerAppStorage).
  const serverStorage =
    isServerMode && storage.diagrams instanceof ServerStorage ? storage.diagrams : null;
</script>

{#if !isServerMode}
  <BrowserDiagramList />
{:else if data.DashboardStartPage && serverStorage}
  <data.DashboardStartPage {serverStorage} />
{/if}
