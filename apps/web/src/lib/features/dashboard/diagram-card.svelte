<script lang="ts">
  // One diagram on the server dashboard (DM-11.1): its thumbnail or placeholder, name,
  // description, dialect, table count and edited and created times, with the exact time as a
  // tooltip. The whole card is one link into the editor, so a click and Enter open it and
  // Ctrl/Cmd+click and a middle click open a new tab, as any link does (DM-01.3). The look is the
  // static list's card (PG-08.2). Its menu (DM-11.3) opens from its button or, at the pointer,
  // from a right-click anywhere on the card. A long name is one line cut with an ellipsis and a
  // description at most two lines, each with its full text in a tooltip (DM-08.4, DM-08.5); an
  // empty description leaves no element and no space.
  import { resolve } from "$app/paths";

  import CutText from "#lib/components/cut-text.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";

  import { describeDashboardTime, describeExactTime } from "./dashboard-time.ts";
  import DiagramCardMenu, { type MenuAnchor } from "./diagram-card-menu.svelte";
  import DiagramThumbnail from "./diagram-thumbnail.svelte";
  import FavoriteStar from "./favorite-star.svelte";

  type Props = {
    diagram: DashboardDiagram;
    now: Date;
    onDelete: (diagram: DashboardDiagram) => void;
    onEdit?: (diagram: DashboardDiagram) => void;
    onMakeCopy?: (diagram: DashboardDiagram) => void;
  };

  let { diagram, now, onDelete, onEdit, onMakeCopy }: Props = $props();

  let isMenuOpen = $state(false);
  let menuAnchor = $state<MenuAnchor | null>(null);

  // The right-click opens the card's own menu at the pointer in place of the browser's menu.
  function openMenuAtPointer(event: MouseEvent) {
    event.preventDefault();
    const pointer = DOMRect.fromRect({ x: event.clientX, y: event.clientY, width: 0, height: 0 });
    menuAnchor = { getBoundingClientRect: () => pointer };
    isMenuOpen = true;
  }
</script>

<article
  class="group relative flex h-full flex-col overflow-hidden rounded-lg border bg-card shadow-sm transition focus-within:border-blueprint/60 hover:border-blueprint/60 hover:shadow-md"
  data-dashboard-diagram={diagram.id}
  oncontextmenu={openMenuAtPointer}
>
  <a
    href={resolve("/d/[id]", { id: diagram.id })}
    class="flex flex-1 flex-col rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
  >
    <DiagramThumbnail
      diagramId={diagram.id}
      thumbnailRevision={diagram.thumbnailRevision}
      dialect={diagram.dialect}
      tableCount={diagram.tableCount}
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1 p-4">
      <CutText
        tag="h3"
        text={diagram.name}
        class="truncate font-medium group-hover:text-blueprint"
        data-diagram-name
      />
      {#if diagram.description !== ""}
        <CutText
          text={diagram.description}
          class="line-clamp-2 text-sm break-words text-muted-foreground"
          data-diagram-description
        />
      {/if}
      <p class="mt-1 font-mono text-xs text-muted-foreground">
        <span data-diagram-dialect>{messages.dialectNames[diagram.dialect]}</span> ·
        <span data-diagram-table-count>{messages.dashboard.tableCount(diagram.tableCount)}</span>
      </p>
      <p class="font-mono text-xs text-muted-foreground">
        <time
          datetime={diagram.editedAt}
          title={describeExactTime(diagram.editedAt)}
          data-diagram-edited
        >
          {messages.dashboard.edited(describeDashboardTime(diagram.editedAt, now))}
        </time>
        ·
        <time
          datetime={diagram.createdAt}
          title={describeExactTime(diagram.createdAt)}
          data-diagram-created
        >
          {messages.dashboard.created(describeDashboardTime(diagram.createdAt, now))}
        </time>
      </p>
    </div>
  </a>
  <!-- The card's buttons sit over the thumbnail's top right corner as siblings of the link, so
       pressing one never opens the diagram. -->
  <div class="absolute top-2 right-2 flex items-center gap-1" data-diagram-card-actions>
    <FavoriteStar {diagram} />
    <DiagramCardMenu
      {diagram}
      {onDelete}
      {onEdit}
      {onMakeCopy}
      bind:open={isMenuOpen}
      bind:anchor={menuAnchor}
    />
  </div>
</article>
