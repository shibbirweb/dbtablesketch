<script lang="ts">
  // The playground on a server (PG-01): the static build's list and editor under /draw, for
  // everyone, on this browser's storage. What is below this layout finds the browser's storage and
  // the playground's addresses where the rest of the server build finds the server's.
  import type { Snippet } from "svelte";

  import { isServerMode } from "#lib/app-info.ts";
  import { playgroundDatabaseName } from "#lib/storage/browser-database.ts";
  import { createPlaygroundPlace } from "#lib/storage/diagram-place.ts";
  import {
    createBrowserAppStorage,
    provideAppStorage,
    provideDiagramPlace,
  } from "#lib/storage/storage-context.ts";

  let { children }: { children: Snippet } = $props();

  // The static build has no such page (+layout.ts), so it has none of this either.
  if (isServerMode) {
    provideAppStorage(createBrowserAppStorage(playgroundDatabaseName));
    provideDiagramPlace(createPlaygroundPlace());
  }
</script>

{@render children()}
