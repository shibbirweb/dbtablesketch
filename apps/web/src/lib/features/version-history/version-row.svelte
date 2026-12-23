<script lang="ts">
  // One version in the History tab (VH-02.1): name, note, when it was tagged and by whom. A click or
  // Enter opens its preview; its menu (VH-02.3) opens from its button, a right-click, Shift+F10 or
  // the menu key. The menu button is no Tab stop, so the whole list is one (VH-02.4).
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import type { VersionSummary } from "#lib/storage/version-storage.ts";

  import { versionListAction } from "./version-list-keys.ts";
  import { describeTaggedTime } from "./version-time.ts";

  type Props = {
    version: VersionSummary;
    index: number;
    versionCount: number;
    isTabStop: boolean;
    /** The version got focus or its menu opened, so it becomes the list's Tab stop. */
    onActivate: () => void;
    onMoveTo: (index: number) => void;
    onOpenPreview?: (version: VersionSummary) => void;
    onRestore?: (version: VersionSummary) => void;
    onDelete?: (version: VersionSummary) => void;
  };

  let {
    version,
    index,
    versionCount,
    isTabStop,
    onActivate,
    onMoveTo,
    onOpenPreview,
    onRestore,
    onDelete,
  }: Props = $props();
  const labels = editorMessages.versionHistory;

  let rowButton = $state<HTMLButtonElement | null>(null);
  let isMenuOpen = $state(false);
  /** Where a right-click opens the menu; null opens it at its button. */
  let menuAnchor = $state<{ getBoundingClientRect: () => DOMRect } | null>(null);

  const taggedTime = $derived(describeTaggedTime(version.taggedAt));
  const noteId = $derived(`version-note-${version.id}`);

  function changeMenuOpen(isOpen: boolean) {
    if (isOpen) {
      onActivate();
    }
    isMenuOpen = isOpen;
  }

  function openMenuAtButton() {
    menuAnchor = null;
    changeMenuOpen(true);
  }

  function handleKey(event: KeyboardEvent) {
    const action = versionListAction(event, index, versionCount);
    if (action === null) {
      return;
    }
    // The arrow keys would also move the canvas's selection.
    event.preventDefault();
    event.stopPropagation();
    if (action.kind === "openMenu") {
      openMenuAtButton();
    } else {
      onMoveTo(action.index);
    }
  }

  function openMenuAtPointer(event: MouseEvent) {
    event.preventDefault();
    // A context menu event the keyboard sent has no pointer type.
    if ("pointerType" in event && event.pointerType === "") {
      openMenuAtButton();
      return;
    }
    const pointer = DOMRect.fromRect({ x: event.clientX, y: event.clientY });
    menuAnchor = { getBoundingClientRect: () => pointer };
    changeMenuOpen(true);
  }

  /** The menu gives focus to the row, since its own button is no Tab stop. */
  function focusRow(event: Event) {
    event.preventDefault();
    rowButton?.focus();
  }
</script>

<li class="group relative" data-version-row={version.id}>
  <button
    bind:this={rowButton}
    type="button"
    id="version-row-{version.id}"
    tabindex={isTabStop ? 0 : -1}
    data-version-tab-stop={isTabStop ? "" : undefined}
    aria-label={labels.versionRow(version.name, taggedTime)}
    aria-describedby={version.note === "" ? undefined : noteId}
    class="flex w-full flex-col gap-0.5 rounded-md py-2 pr-9 pl-2.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    onfocus={onActivate}
    onclick={() => onOpenPreview?.(version)}
    onkeydown={handleKey}
    oncontextmenu={openMenuAtPointer}
  >
    <span class="text-sm font-medium wrap-anywhere" data-version-name>{version.name}</span>
    {#if version.note !== ""}
      <span
        id={noteId}
        class="text-xs wrap-anywhere whitespace-pre-line text-muted-foreground"
        data-version-note
      >
        {version.note}
      </span>
    {/if}
    <span class="text-xs wrap-anywhere text-muted-foreground">
      <time datetime={version.taggedAt}>{taggedTime}</time>
      {#if version.author !== null}
        · <span data-version-author>{version.author}</span>
      {/if}
    </span>
  </button>
  <div class="absolute top-1.5 right-1.5">
    <DropdownMenu.Root
      bind:open={() => isMenuOpen, changeMenuOpen}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          menuAnchor = null;
        }
      }}
    >
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <Button
            {...props}
            variant="ghost"
            size="icon-sm"
            tabindex={-1}
            class="text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
            aria-label={labels.versionActions(version.name)}
          >
            <EllipsisIcon aria-hidden="true" class="size-4" />
          </Button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        align="end"
        class="w-44"
        customAnchor={menuAnchor}
        onCloseAutoFocus={focusRow}
      >
        {#if onOpenPreview}
          <DropdownMenu.Item onSelect={() => onOpenPreview(version)}>
            {labels.openPreview}
          </DropdownMenu.Item>
        {/if}
        {#if onRestore}
          <DropdownMenu.Item onSelect={() => onRestore(version)}>{labels.restore}</DropdownMenu.Item
          >
        {/if}
        {#if onDelete}
          <DropdownMenu.Separator />
          <DropdownMenu.Item variant="destructive" onSelect={() => onDelete(version)}>
            {labels.deleteVersion}
          </DropdownMenu.Item>
        {/if}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </div>
</li>
