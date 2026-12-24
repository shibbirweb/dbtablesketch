<script lang="ts">
  // One saved diagram on the list (PG-08.2): name, dialect, table count and when it was last
  // saved, the linked folder and file when it has one (PG-09.8), a link into the editor, and an
  // actions menu with Rename and Delete.
  import DatabaseIcon from "@lucide/svelte/icons/database";
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import FileIcon from "@lucide/svelte/icons/file";
  import FolderIcon from "@lucide/svelte/icons/folder";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import type { DiagramSummary } from "#lib/storage/storage-adapter.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { linkedFilePath, type LinkedFile } from "./save-places.ts";
  import { describeSavedTime } from "./saved-time.ts";

  type Props = {
    diagram: DiagramSummary;
    now: Date;
    /** The linked folder and file (PG-09.8); null when the diagram has no link. */
    linkedFile?: LinkedFile | null;
    onRename: (diagram: DiagramSummary) => void;
    onDelete: (diagram: DiagramSummary) => void;
  };

  let { diagram, now, linkedFile = null, onRename, onDelete }: Props = $props();

  const place = useDiagramPlace();
</script>

<article
  class="group relative flex items-start gap-3 rounded-lg border bg-card p-4 shadow-sm transition focus-within:border-blueprint/60 hover:border-blueprint/60 hover:shadow-md"
  data-saved-diagram={diagram.id}
>
  <span
    class="blueprint-grid flex size-10 shrink-0 items-center justify-center rounded-md border bg-canvas text-blueprint"
    aria-hidden="true"
  >
    <DatabaseIcon class="size-4" />
  </span>
  <div class="min-w-0 flex-1">
    <h3 class="truncate font-medium group-hover:text-blueprint">
      <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
      <a
        href={place.diagramPath(diagram.id)}
        class="rounded-sm after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
      >
        {diagram.name}
      </a>
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    </h3>
    <p class="mt-1 font-mono text-xs text-muted-foreground">
      {messages.tableCount(diagram.tableCount)} ·
      <time datetime={diagram.savedAt}>
        {messages.savedAgo(describeSavedTime(diagram.savedAt, now))}
      </time>
    </p>
    {#if linkedFile}
      {@const path = linkedFilePath(linkedFile)}
      <p
        class="mt-0.5 flex min-w-0 items-center gap-1 font-mono text-xs text-muted-foreground"
        data-linked-file-name
      >
        {#if linkedFile.folderName === null}
          <FileIcon aria-hidden="true" class="size-3.5 shrink-0" data-icon="file" />
        {:else}
          <FolderIcon aria-hidden="true" class="size-3.5 shrink-0" data-icon="folder" />
        {/if}
        <span class="truncate" title={path}>{path}</span>
      </p>
    {/if}
  </div>
  <span class="rounded border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
    {messages.dialectNames[diagram.dialect]}
  </span>
  <DropdownMenu.Root>
    <DropdownMenu.Trigger
      class="relative z-10 -my-1 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none data-[state=open]:bg-accent"
      aria-label={messages.diagramActions(diagram.name)}
    >
      <EllipsisIcon aria-hidden="true" class="size-4" />
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="w-40">
      <DropdownMenu.Item onSelect={() => onRename(diagram)}>
        {messages.renameDiagram}
      </DropdownMenu.Item>
      <DropdownMenu.Item variant="destructive" onSelect={() => onDelete(diagram)}>
        {messages.deleteDiagram}
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
</article>
