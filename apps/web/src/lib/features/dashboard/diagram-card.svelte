<script lang="ts">
  // One diagram on the server dashboard (DM-11.1): its thumbnail or placeholder, name,
  // description, dialect, table count, Public or Private (DM-09.3) and edited and created times,
  // with the exact time as a tooltip. The whole card is one link into the editor, so a click and
  // Enter open it and Ctrl/Cmd+click and a middle click open a new tab, as any link does (DM-01.3).
  // The look is the static list's card (PG-08.2). Its menu (DM-11.3) opens from its button or, at the pointer,
  // from a right-click anywhere on the card. A long name is one line cut with an ellipsis and a
  // description at most two lines, each with its full text in a tooltip (DM-08.4, DM-08.5); an
  // empty description leaves no element and no space. For screen readers the link is named in one
  // short sentence, and Shift+F10 or the context menu key opens the menu from the keyboard (DM-11.5).
  import GlobeIcon from "@lucide/svelte/icons/globe";
  import LockIcon from "@lucide/svelte/icons/lock";

  import CutText from "#lib/components/cut-text.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { shareMessages } from "#lib/i18n/share-messages.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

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

  const place = useDiagramPlace();

  let isMenuOpen = $state(false);
  let menuAnchor = $state<MenuAnchor | null>(null);
  let focusAfterMenu = $state<HTMLElement | null>(null);

  const isPublic = $derived(diagram.visibility === "public");
  const VisibilityIcon = $derived(isPublic ? GlobeIcon : LockIcon);
  const visibilityText = $derived(shareMessages.visibility[diagram.visibility]);
  const linkName = $derived(
    messages.dashboard.cardLinkName({
      name: diagram.name,
      dialect: messages.dialectNames[diagram.dialect],
      tableCount: diagram.tableCount,
      visibility: visibilityText.toLowerCase(),
      editedText: describeDashboardTime(diagram.editedAt, now),
    }),
  );

  /** Opens the menu at its button from the keyboard; Escape gives focus back to `focused`. */
  function openMenuFromKeyboard(focused: EventTarget | null) {
    menuAnchor = null;
    focusAfterMenu = focused instanceof HTMLElement ? focused : null;
    isMenuOpen = true;
  }

  function isMenuKey(event: KeyboardEvent): boolean {
    return (event.key === "F10" && event.shiftKey) || event.key === "ContextMenu";
  }

  function openMenuByKey(event: KeyboardEvent) {
    if (!isMenuKey(event)) {
      return;
    }
    event.preventDefault();
    openMenuFromKeyboard(event.target);
  }

  // The right-click opens the card's own menu at the pointer in place of the browser's menu. A
  // context menu event the keyboard sent (no pointer type) opens it at its button instead.
  function openMenuAtPointer(event: MouseEvent) {
    event.preventDefault();
    if ("pointerType" in event && event.pointerType === "") {
      openMenuFromKeyboard(event.target);
      return;
    }
    focusAfterMenu = null;
    const pointer = DOMRect.fromRect({ x: event.clientX, y: event.clientY, width: 0, height: 0 });
    menuAnchor = { getBoundingClientRect: () => pointer };
    isMenuOpen = true;
  }
</script>

<!-- The keys reach the article from its link, star and menu button, which handle the rest of the
     keyboard themselves, so the article needs no role of its own. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<article
  class="group relative flex h-full flex-col overflow-hidden rounded-lg border bg-card shadow-sm transition focus-within:border-blueprint/60 hover:border-blueprint/60 hover:shadow-md"
  data-dashboard-diagram={diagram.id}
  oncontextmenu={openMenuAtPointer}
  onkeydown={openMenuByKey}
>
  <!-- The focus ring is an outline drawn inside the link, so the card's rounded clip never hides
       it and the thumbnail never covers it. Screen readers read the link's one sentence, which
       starts with the visible name; the card's own texts are hidden from them, so they never read
       the dialect and table count twice. -->
  <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
  <a
    href={place.diagramPath(diagram.id)}
    class="flex flex-1 flex-col rounded-lg focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring focus-visible:outline-solid"
    data-diagram-link
  >
    <span class="sr-only">{linkName}</span>
    <div class="flex flex-1 flex-col" aria-hidden="true">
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
          ·
          <span class={isPublic ? "whitespace-nowrap text-blueprint" : "whitespace-nowrap"}
            ><VisibilityIcon class="mr-1 mb-0.5 inline size-3" /><span data-diagram-visibility
              >{visibilityText}</span
            ></span
          >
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
    </div>
  </a>
  <!-- eslint-enable svelte/no-navigation-without-resolve -->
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
      bind:focusAfterClose={focusAfterMenu}
    />
  </div>
</article>
