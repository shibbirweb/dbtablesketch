<script lang="ts">
  // The sample's dialect in the status bar (feature 4): the shared dialect menu, switching the
  // preview's diagram (DB-14.1).
  import DialectMenu from "#lib/features/shell/dialect-menu.svelte";

  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";

  const diagram = usePreviewDiagram();
</script>

<DialectMenu dialect={diagram.dialect} onChangeDialect={(dialect) => diagram.setDialect(dialect)} />
