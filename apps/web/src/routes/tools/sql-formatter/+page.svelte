<script lang="ts">
  // The SQL formatter (TL-01), in both builds; on a server it opens without signing in.
  import { resolve } from "$app/paths";

  import AppSqlFormatter from "#lib/features/tools/app-sql-formatter.svelte";
</script>

<AppSqlFormatter
  toolsHref={resolve("/tools")}
  sqlToDiagramHref={resolve("/tools/sql-to-diagram")}
/>
