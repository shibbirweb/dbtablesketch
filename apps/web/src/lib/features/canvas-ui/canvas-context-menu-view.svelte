<script lang="ts" module>
  import type { Alignment, DistributeAxis } from "./arrange-tables.ts";

  /** What was right-clicked, and where on the page (SE-05). */
  export type ContextMenuKind = "table" | "tables" | "group" | "note" | "relationship" | "canvas";

  /** A color the Color submenu offers: its name for the label and a CSS color for the swatch. */
  export type MenuColor = { name: string; label: string; swatch: string };

  /**
   * What each item does. An item whose action is missing is left out (Tidy line on an automatic
   * line, for example); both canvases pass the same items (SE-05.4).
   */
  export type ContextMenuActions = {
    rename?: () => void;
    setColor?: (colorName: string) => void;
    moveToGroup?: (groupId: string | undefined) => void;
    newGroup?: () => void;
    toggleCollapsed?: () => void;
    toggleLocked?: () => void;
    toggleFocus?: () => void;
    showInList?: () => void;
    /** Goes to the table's block in the code (CM-07.1), which takes the focus. */
    showInCode?: () => void;
    /** Opens the table's page in the docs (DC-07.2). */
    viewDocs?: () => void;
    zoomTo?: () => void;
    copy?: () => void;
    duplicate?: () => void;
    delete?: () => void;
    groupThem?: () => void;
    align?: (alignment: Alignment) => void;
    distribute?: (axis: DistributeAxis) => void;
    editNote?: () => void;
    tidyLine?: () => void;
    resetLine?: () => void;
    reverseFlow?: () => void;
    addTableHere?: () => void;
    addNoteHere?: () => void;
    paste?: () => void;
    selectAll?: () => void;
    fitToView?: () => void;
  };

  /** The items that change what the code says; the others move, size and look (CM-04.7). */
  const schemaActionNames = [
    "rename",
    "setColor",
    "moveToGroup",
    "newGroup",
    "duplicate",
    "delete",
    "groupThem",
    "editNote",
    "addTableHere",
    "addNoteHere",
    "paste",
  ] as const satisfies (keyof ContextMenuActions)[];

  function withoutSchemaActions(actions: ContextMenuActions): ContextMenuActions {
    const shownActions = { ...actions };
    for (const actionName of schemaActionNames) {
      delete shownActions[actionName];
    }
    return shownActions;
  }

  /** The state the items read their labels from. */
  export type ContextMenuState = {
    /** The table's, group's name; the tables' count. */
    title?: string;
    selectedTableCount?: number;
    isCollapsed?: boolean;
    isLocked?: boolean;
    isFocusModeOn?: boolean;
    canPaste?: boolean;
    colors?: MenuColor[];
    groups?: { id: string; name: string; swatch: string }[];
  };
</script>

<script lang="ts">
  // The canvas right-click menu (SE-05, the design preview's menu), shared by the preview and the
  // real canvas: the actions for what was right-clicked, a table, several tables, a group, a note,
  // a line or empty canvas, each with its shortcut. It is the shared dropdown menu opened at the
  // pointer, so the arrow keys, Enter and Escape work (SE-05.4). Each canvas passes what the items
  // do, running the same commands as their shortcuts and menu items (SE-05.3).
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { alignments, distributeAxes } from "./arrange-tables.ts";

  type Props = {
    kind: ContextMenuKind | null;
    clientX: number;
    clientY: number;
    state: ContextMenuState;
    actions: ContextMenuActions;
    /** Why the schema waits (CM-04.7), said above the items that are left; null when it does not. */
    schemaPauseReason?: string | null;
    onClose: () => void;
  };

  let {
    kind,
    clientX,
    clientY,
    state,
    actions: givenActions,
    schemaPauseReason = null,
    onClose,
  }: Props = $props();
  const actions = $derived(
    schemaPauseReason === null ? givenActions : withoutSchemaActions(givenActions),
  );
  const labels = messages.contextMenu;
  /** Whether the chosen item puts the focus elsewhere, so closing leaves it alone. */
  let isFocusTaken = false;
  const selectedCount = $derived(state.selectedTableCount ?? 0);
</script>

{#snippet shortcut(keys: string)}
  <DropdownMenu.Shortcut class="font-mono tracking-normal"
    >{formatShortcut(keys)}</DropdownMenu.Shortcut
  >
{/snippet}

{#snippet swatch(color: string)}
  <span aria-hidden="true" class="size-3 rounded-[3px]" style="background: {color};"></span>
{/snippet}

{#snippet colorSubmenu()}
  {#if actions.setColor && state.colors}
    {@const setColor = actions.setColor}
    <DropdownMenu.Sub>
      <DropdownMenu.SubTrigger>{labels.color}</DropdownMenu.SubTrigger>
      <DropdownMenu.SubContent class="w-40">
        {#each state.colors as color (color.name)}
          <DropdownMenu.Item onSelect={() => setColor(color.name)}>
            {@render swatch(color.swatch)}{color.label}
          </DropdownMenu.Item>
        {/each}
      </DropdownMenu.SubContent>
    </DropdownMenu.Sub>
  {/if}
{/snippet}

{#snippet zoomItem()}
  {#if actions.zoomTo}
    <DropdownMenu.Item onSelect={actions.zoomTo}>
      {labels.zoomTo}{@render shortcut("Shift+2")}
    </DropdownMenu.Item>
  {/if}
{/snippet}

{#snippet copyAndDuplicate(copyLabel: string)}
  {#if actions.copy}
    <DropdownMenu.Item onSelect={actions.copy}>
      {copyLabel}{@render shortcut("Mod+C")}
    </DropdownMenu.Item>
  {/if}
  {#if actions.duplicate}
    <DropdownMenu.Item onSelect={actions.duplicate}>
      {labels.duplicate}{@render shortcut("Mod+D")}
    </DropdownMenu.Item>
  {/if}
{/snippet}

{#snippet deleteItem(deleteLabel: string, hasShortcut: boolean)}
  {#if actions.delete}
    <DropdownMenu.Item variant="destructive" onSelect={actions.delete}>
      {deleteLabel}{#if hasShortcut}{@render shortcut("Delete")}{/if}
    </DropdownMenu.Item>
  {/if}
{/snippet}

<DropdownMenu.Root
  open={kind !== null}
  onOpenChange={(open) => {
    if (!open) {
      onClose();
    }
  }}
>
  <DropdownMenu.Trigger
    aria-hidden="true"
    tabindex={-1}
    class="pointer-events-none fixed size-0"
    style="left: {clientX}px; top: {clientY}px;"
  />
  <!-- Rendered in the canvas, not portaled to the body, so it stays inside a landmark. -->
  <DropdownMenu.Content
    class="w-56"
    align="start"
    side="bottom"
    data-canvas-context-menu
    onCloseAutoFocus={(event) => {
      if (isFocusTaken) {
        event.preventDefault();
        isFocusTaken = false;
      }
    }}
    portalProps={{ disabled: true }}
  >
    {#if schemaPauseReason !== null}
      <DropdownMenu.Label class="text-xs font-normal text-muted-foreground">
        {schemaPauseReason}
      </DropdownMenu.Label>
    {/if}
    {#if kind === "table"}
      <DropdownMenu.Label class="truncate font-mono text-xs">{state.title}</DropdownMenu.Label>
      {#if actions.rename}
        <DropdownMenu.Item onSelect={actions.rename}>
          {labels.rename}{@render shortcut("F2")}
        </DropdownMenu.Item>
      {/if}
      {@render colorSubmenu()}
      {#if actions.moveToGroup && state.groups}
        {@const moveToGroup = actions.moveToGroup}
        <DropdownMenu.Sub>
          <DropdownMenu.SubTrigger>{labels.moveToGroup}</DropdownMenu.SubTrigger>
          <DropdownMenu.SubContent class="w-48">
            <DropdownMenu.Item onSelect={() => moveToGroup(undefined)}>
              {messages.noGroup}
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            {#each state.groups as candidateGroup (candidateGroup.id)}
              <DropdownMenu.Item onSelect={() => moveToGroup(candidateGroup.id)}>
                {@render swatch(candidateGroup.swatch)}{candidateGroup.name}
              </DropdownMenu.Item>
            {/each}
            {#if actions.newGroup}
              <DropdownMenu.Separator />
              <DropdownMenu.Item onSelect={actions.newGroup}>
                {labels.newGroup}{@render shortcut("Mod+G")}
              </DropdownMenu.Item>
            {/if}
          </DropdownMenu.SubContent>
        </DropdownMenu.Sub>
      {/if}
      {#if actions.toggleCollapsed}
        <DropdownMenu.Item onSelect={actions.toggleCollapsed}>
          {state.isCollapsed ? labels.expand : labels.collapse}
        </DropdownMenu.Item>
      {/if}
      {#if actions.toggleLocked}
        <DropdownMenu.Item onSelect={actions.toggleLocked}>
          {state.isLocked ? labels.unlock : labels.lock}
        </DropdownMenu.Item>
      {/if}
      {#if actions.toggleFocus}
        <DropdownMenu.Item onSelect={actions.toggleFocus}>
          {state.isFocusModeOn ? labels.stopFocus : labels.focus}{@render shortcut("F")}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Separator />
      {#if actions.showInList}
        <DropdownMenu.Item onSelect={actions.showInList}>
          {labels.showInList}
        </DropdownMenu.Item>
      {/if}
      {#if actions.showInCode}
        {@const showInCode = actions.showInCode}
        <DropdownMenu.Item
          onSelect={() => {
            isFocusTaken = true;
            showInCode();
          }}
        >
          {codeModeMessages.showInCode}
        </DropdownMenu.Item>
      {/if}
      {#if actions.viewDocs}
        <DropdownMenu.Item onSelect={actions.viewDocs}>
          {editorMessages.docs.viewTable}
        </DropdownMenu.Item>
      {/if}
      {@render zoomItem()}
      <DropdownMenu.Separator />
      {@render copyAndDuplicate(labels.copy)}
      <DropdownMenu.Separator />
      {@render deleteItem(labels.delete, true)}
    {:else if kind === "tables"}
      <DropdownMenu.Label class="text-xs"
        >{messages.tablesSelected(selectedCount)}</DropdownMenu.Label
      >
      {#if actions.groupThem}
        <DropdownMenu.Item onSelect={actions.groupThem}>
          {labels.groupThem}{@render shortcut("Mod+G")}
        </DropdownMenu.Item>
      {/if}
      {#if actions.align && actions.distribute}
        {@const align = actions.align}
        {@const distribute = actions.distribute}
        <DropdownMenu.Sub>
          <DropdownMenu.SubTrigger>{messages.arrange.title}</DropdownMenu.SubTrigger>
          <DropdownMenu.SubContent class="w-48">
            {#each alignments as alignment (alignment)}
              <DropdownMenu.Item onSelect={() => align(alignment)}>
                {messages.arrange.align[alignment]}
              </DropdownMenu.Item>
            {/each}
            <DropdownMenu.Separator />
            {#each distributeAxes as axis (axis)}
              <DropdownMenu.Item disabled={selectedCount < 3} onSelect={() => distribute(axis)}>
                {messages.arrange.distribute[axis]}
              </DropdownMenu.Item>
            {/each}
          </DropdownMenu.SubContent>
        </DropdownMenu.Sub>
      {/if}
      {#if actions.toggleCollapsed}
        <DropdownMenu.Item onSelect={actions.toggleCollapsed}>
          {state.isCollapsed ? labels.expand : labels.collapse}
        </DropdownMenu.Item>
      {/if}
      {#if actions.toggleLocked}
        <DropdownMenu.Item onSelect={actions.toggleLocked}>
          {state.isLocked ? labels.unlock : labels.lock}
        </DropdownMenu.Item>
      {/if}
      {@render zoomItem()}
      <DropdownMenu.Separator />
      {@render copyAndDuplicate(labels.copy)}
      <DropdownMenu.Separator />
      {@render deleteItem(labels.delete, true)}
    {:else if kind === "group"}
      <DropdownMenu.Label class="truncate text-xs">{state.title}</DropdownMenu.Label>
      {#if actions.rename}
        <DropdownMenu.Item onSelect={actions.rename}>
          {labels.rename}{@render shortcut("F2")}
        </DropdownMenu.Item>
      {/if}
      {@render colorSubmenu()}
      {@render zoomItem()}
      {#if actions.copy}
        <DropdownMenu.Item onSelect={actions.copy}>
          {labels.copyTables}{@render shortcut("Mod+C")}
        </DropdownMenu.Item>
      {/if}
      {#if actions.toggleLocked}
        <DropdownMenu.Item onSelect={actions.toggleLocked}>
          {state.isLocked ? labels.unlockGroup : labels.lockGroup}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Separator />
      {@render deleteItem(messages.deleteGroup, false)}
    {:else if kind === "note"}
      {@render colorSubmenu()}
      {#if actions.editNote}
        <DropdownMenu.Item onSelect={actions.editNote}>{labels.editNote}</DropdownMenu.Item>
      {/if}
      {#if actions.duplicate}
        <DropdownMenu.Item onSelect={actions.duplicate}>
          {labels.duplicate}{@render shortcut("Mod+D")}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Separator />
      {@render deleteItem(messages.deleteNote, true)}
    {:else if kind === "relationship"}
      {#if actions.tidyLine}
        <DropdownMenu.Item onSelect={actions.tidyLine}>
          {messages.tidyRelationshipLine}
        </DropdownMenu.Item>
      {/if}
      {#if actions.resetLine}
        <DropdownMenu.Item onSelect={actions.resetLine}>
          {messages.resetRelationshipLine}
        </DropdownMenu.Item>
      {/if}
      {#if actions.reverseFlow}
        <DropdownMenu.Item onSelect={actions.reverseFlow}>
          {labels.reverseFlow}
        </DropdownMenu.Item>
      {/if}
      {@render zoomItem()}
      <DropdownMenu.Separator />
      {@render deleteItem(messages.deleteRelationship, true)}
    {:else if kind === "canvas"}
      {#if actions.addTableHere}
        <DropdownMenu.Item onSelect={actions.addTableHere}>
          {labels.addTableHere}{@render shortcut("T")}
        </DropdownMenu.Item>
      {/if}
      {#if actions.addNoteHere}
        <DropdownMenu.Item onSelect={actions.addNoteHere}>
          {labels.addNoteHere}{@render shortcut("N")}
        </DropdownMenu.Item>
      {/if}
      {#if actions.paste}
        <DropdownMenu.Item disabled={!state.canPaste} onSelect={actions.paste}>
          {labels.paste}{@render shortcut("Mod+V")}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Separator />
      {#if actions.selectAll}
        <DropdownMenu.Item onSelect={actions.selectAll}>
          {labels.selectAll}{@render shortcut("Mod+A")}
        </DropdownMenu.Item>
      {/if}
      {#if actions.fitToView}
        <DropdownMenu.Item onSelect={actions.fitToView}>
          {messages.fitToView}{@render shortcut("Shift+1")}
        </DropdownMenu.Item>
      {/if}
    {/if}
  </DropdownMenu.Content>
</DropdownMenu.Root>
