<script lang="ts">
  // A snapshot of the playground (PG-07.5; 11-ui-architecture.md, Routes), open without signing in.
  import { isServerMode } from "#lib/app-info.ts";
  import SnapshotPage from "#lib/features/sharing/snapshot-page.svelte";
</script>

{#if isServerMode}
  <SnapshotPage />
{/if}
