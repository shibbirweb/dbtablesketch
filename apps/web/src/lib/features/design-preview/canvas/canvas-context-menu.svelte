<script lang="ts" module>
  /** What was right-clicked (feature 17), and where, in page and diagram coordinates. */
  export type ContextMenuTarget = {
    kind: "table" | "tables" | "group" | "note" | "relationship" | "canvas";
    id?: string;
    clientX: number;
    clientY: number;
    diagramX: number;
    diagramY: number;
  };
</script>

<script lang="ts">
  // The canvas right-click menu (feature 17): the actions for what was right-clicked, a table,
  // several tables, a group, a note, a line or empty canvas, with their shortcuts. It is the
  // shared dropdown menu, opened at the pointer, so the arrow keys, Enter and Escape work.
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { messages } from "#lib/i18n/en.ts";

  import {
    addNoteAt,
    addTableAt,
    alignSelection,
    copySelection,
    deleteSelection,
    distributeSelection,
    duplicateSelection,
    groupSelection,
    pasteClipboard,
    selectAllTables,
  } from "../editor-actions.ts";
  import { useEditorPreviewState } from "../editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "../preview-diagram.svelte.ts";
  import { groupColorNames, noteColorNames, tableColorNames } from "../sample-schema.ts";

  type Props = {
    target: ContextMenuTarget | null;
    onClose: () => void;
    /** Tidy line works on the selected line's drawn route, which the canvas has. */
    onTidyLine: (relationshipId: string) => void;
  };

  let { target, onClose, onTidyLine }: Props = $props();
  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const labels = messages.contextMenu;

  const table = $derived(
    target?.kind === "table" && target.id ? diagram.table(target.id) : undefined,
  );
  const group = $derived(
    target?.kind === "group"
      ? diagram.groups.find((candidate) => candidate.id === target.id)
      : undefined,
  );
  const note = $derived(
    target?.kind === "note"
      ? diagram.notes.find((candidate) => candidate.id === target.id)
      : undefined,
  );
  const relationship = $derived(
    target?.kind === "relationship"
      ? diagram.relationships.find((candidate) => candidate.id === target.id)
      : undefined,
  );
  const selectedTables = $derived(
    diagram.tables.filter((candidate) => editor.isTableSelected(candidate.id)),
  );
  const areAllSelectedCollapsed = $derived(
    selectedTables.every((candidate) => candidate.isCollapsed),
  );
  const areAllSelectedLocked = $derived(selectedTables.every((candidate) => candidate.isLocked));
  /** A group's tables, for locking the group (feature 31). */
  const groupTables = $derived(
    group ? diagram.tables.filter((candidate) => candidate.groupId === group.id) : [],
  );
  const isGroupLocked = $derived(
    groupTables.length > 0 && groupTables.every((candidate) => candidate.isLocked),
  );
</script>

{#snippet shortcut(keys: string)}
  <DropdownMenu.Shortcut class="font-mono tracking-normal"
    >{formatShortcut(keys)}</DropdownMenu.Shortcut
  >
{/snippet}

{#snippet swatch(color: string)}
  <span aria-hidden="true" class="size-3 rounded-[3px]" style="background: {color};"></span>
{/snippet}

<DropdownMenu.Root
  open={target !== null}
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
    style="left: {target?.clientX ?? 0}px; top: {target?.clientY ?? 0}px;"
  />
  <!-- Rendered in the canvas, not portaled to the body, so it stays inside a landmark. -->
  <DropdownMenu.Content
    class="w-56"
    align="start"
    side="bottom"
    data-canvas-context-menu
    portalProps={{ disabled: true }}
  >
    {#if table}
      <DropdownMenu.Label class="truncate font-mono text-xs">{table.name}</DropdownMenu.Label>
      <DropdownMenu.Item
        onSelect={() => {
          editor.selectTable(table.id);
          editor.showLeftPanelTab("tables");
          editor.tableToRename = table.id;
        }}
      >
        {labels.rename}{@render shortcut("F2")}
      </DropdownMenu.Item>
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger>{labels.color}</DropdownMenu.SubTrigger>
        <DropdownMenu.SubContent class="w-40">
          {#each tableColorNames as colorName (colorName)}
            <DropdownMenu.Item onSelect={() => diagram.setTableColor(table.id, colorName)}>
              {@render swatch(`var(--table-${colorName})`)}{messages.tableColors[colorName]}
            </DropdownMenu.Item>
          {/each}
        </DropdownMenu.SubContent>
      </DropdownMenu.Sub>
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger>{labels.moveToGroup}</DropdownMenu.SubTrigger>
        <DropdownMenu.SubContent class="w-48">
          <DropdownMenu.Item onSelect={() => diagram.setTableGroup(table.id, undefined)}>
            {messages.noGroup}
          </DropdownMenu.Item>
          <DropdownMenu.Separator />
          {#each diagram.groups as candidateGroup (candidateGroup.id)}
            <DropdownMenu.Item onSelect={() => diagram.setTableGroup(table.id, candidateGroup.id)}>
              {@render swatch(`var(--table-${candidateGroup.color})`)}{candidateGroup.name}
            </DropdownMenu.Item>
          {/each}
          <DropdownMenu.Separator />
          <DropdownMenu.Item onSelect={() => groupSelection(editor, diagram)}>
            {labels.newGroup}{@render shortcut("Mod+G")}
          </DropdownMenu.Item>
        </DropdownMenu.SubContent>
      </DropdownMenu.Sub>
      <DropdownMenu.Item
        onSelect={() => diagram.setTablesCollapsed([table.id], !table.isCollapsed)}
      >
        {table.isCollapsed ? labels.expand : labels.collapse}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => diagram.setTablesLocked([table.id], !table.isLocked)}>
        {table.isLocked ? labels.unlock : labels.lock}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => (editor.isFocusModeOn = !editor.isFocusModeOn)}>
        {editor.isFocusModeOn ? labels.stopFocus : labels.focus}{@render shortcut("F")}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item onSelect={() => editor.revealTableInList(table.id)}>
        {labels.showInList}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => editor.zoomToSelection()}>
        {labels.zoomTo}{@render shortcut("Shift+2")}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item onSelect={() => void copySelection(editor, diagram)}>
        {labels.copy}{@render shortcut("Mod+C")}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => duplicateSelection(editor, diagram)}>
        {labels.duplicate}{@render shortcut("Mod+D")}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item variant="destructive" onSelect={() => deleteSelection(editor, diagram)}>
        {labels.delete}{@render shortcut("Delete")}
      </DropdownMenu.Item>
    {:else if target?.kind === "tables"}
      <DropdownMenu.Label class="text-xs"
        >{messages.tablesSelected(selectedTables.length)}</DropdownMenu.Label
      >
      <DropdownMenu.Item onSelect={() => groupSelection(editor, diagram)}>
        {labels.groupThem}{@render shortcut("Mod+G")}
      </DropdownMenu.Item>
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger>{messages.arrange.title}</DropdownMenu.SubTrigger>
        <DropdownMenu.SubContent class="w-48">
          {#each ["left", "center", "right", "top", "middle", "bottom"] as const as alignment (alignment)}
            <DropdownMenu.Item onSelect={() => alignSelection(editor, diagram, alignment)}>
              {messages.arrange.align[alignment]}
            </DropdownMenu.Item>
          {/each}
          <DropdownMenu.Separator />
          {#each ["horizontal", "vertical"] as const as axis (axis)}
            <DropdownMenu.Item
              disabled={selectedTables.length < 3}
              onSelect={() => distributeSelection(editor, diagram, axis)}
            >
              {messages.arrange.distribute[axis]}
            </DropdownMenu.Item>
          {/each}
        </DropdownMenu.SubContent>
      </DropdownMenu.Sub>
      <DropdownMenu.Item
        onSelect={() =>
          diagram.setTablesCollapsed(
            selectedTables.map((candidate) => candidate.id),
            !areAllSelectedCollapsed,
          )}
      >
        {areAllSelectedCollapsed ? labels.expand : labels.collapse}
      </DropdownMenu.Item>
      <DropdownMenu.Item
        onSelect={() =>
          diagram.setTablesLocked(
            selectedTables.map((candidate) => candidate.id),
            !areAllSelectedLocked,
          )}
      >
        {areAllSelectedLocked ? labels.unlock : labels.lock}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => editor.zoomToSelection()}>
        {labels.zoomTo}{@render shortcut("Shift+2")}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item onSelect={() => void copySelection(editor, diagram)}>
        {labels.copy}{@render shortcut("Mod+C")}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => duplicateSelection(editor, diagram)}>
        {labels.duplicate}{@render shortcut("Mod+D")}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item variant="destructive" onSelect={() => deleteSelection(editor, diagram)}>
        {labels.delete}{@render shortcut("Delete")}
      </DropdownMenu.Item>
    {:else if group}
      <DropdownMenu.Label class="truncate text-xs">{group.name}</DropdownMenu.Label>
      <DropdownMenu.Item onSelect={() => (editor.groupToRename = group.id)}>
        {labels.rename}{@render shortcut("F2")}
      </DropdownMenu.Item>
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger>{labels.color}</DropdownMenu.SubTrigger>
        <DropdownMenu.SubContent class="w-40">
          {#each groupColorNames as colorName (colorName)}
            <DropdownMenu.Item onSelect={() => diagram.setGroupColor(group.id, colorName)}>
              {@render swatch(`var(--table-${colorName})`)}{messages.tableColors[colorName]}
            </DropdownMenu.Item>
          {/each}
        </DropdownMenu.SubContent>
      </DropdownMenu.Sub>
      <DropdownMenu.Item onSelect={() => editor.zoomToSelection()}>
        {labels.zoomTo}{@render shortcut("Shift+2")}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => void copySelection(editor, diagram)}>
        {labels.copyTables}{@render shortcut("Mod+C")}
      </DropdownMenu.Item>
      <DropdownMenu.Item
        onSelect={() =>
          diagram.setTablesLocked(
            groupTables.map((candidate) => candidate.id),
            !isGroupLocked,
          )}
      >
        {isGroupLocked ? labels.unlockGroup : labels.lockGroup}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item variant="destructive" onSelect={() => deleteSelection(editor, diagram)}>
        {messages.deleteGroup}
      </DropdownMenu.Item>
    {:else if note}
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger>{labels.color}</DropdownMenu.SubTrigger>
        <DropdownMenu.SubContent class="w-40">
          {#each noteColorNames as colorName (colorName)}
            <DropdownMenu.Item onSelect={() => diagram.setNoteColor(note.id, colorName)}>
              {@render swatch(`var(--note-${colorName})`)}{messages.noteColors[colorName]}
            </DropdownMenu.Item>
          {/each}
        </DropdownMenu.SubContent>
      </DropdownMenu.Sub>
      <DropdownMenu.Item onSelect={() => (editor.noteToEdit = note.id)}
        >{labels.editNote}</DropdownMenu.Item
      >
      <DropdownMenu.Item onSelect={() => duplicateSelection(editor, diagram)}>
        {labels.duplicate}{@render shortcut("Mod+D")}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item variant="destructive" onSelect={() => deleteSelection(editor, diagram)}>
        {messages.deleteNote}{@render shortcut("Delete")}
      </DropdownMenu.Item>
    {:else if relationship}
      {#if relationship.route}
        <DropdownMenu.Item onSelect={() => onTidyLine(relationship.id)}>
          {messages.tidyRelationshipLine}
        </DropdownMenu.Item>
      {/if}
      {#if relationship.route || relationship.bend}
        <DropdownMenu.Item onSelect={() => diagram.resetRelationshipBend(relationship.id)}>
          {messages.resetRelationshipLine}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Item onSelect={() => diagram.reverseRelationshipFlow(relationship.id)}>
        {labels.reverseFlow}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => editor.zoomToSelection()}>
        {labels.zoomTo}{@render shortcut("Shift+2")}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item variant="destructive" onSelect={() => deleteSelection(editor, diagram)}>
        {messages.deleteRelationship}{@render shortcut("Delete")}
      </DropdownMenu.Item>
    {:else if target?.kind === "canvas"}
      <DropdownMenu.Item
        onSelect={() => addTableAt(editor, diagram, target.diagramX - 20, target.diagramY - 20)}
      >
        {labels.addTableHere}{@render shortcut("T")}
      </DropdownMenu.Item>
      <DropdownMenu.Item
        onSelect={() => addNoteAt(editor, diagram, target.diagramX, target.diagramY)}
      >
        {labels.addNoteHere}{@render shortcut("N")}
      </DropdownMenu.Item>
      <DropdownMenu.Item
        disabled={editor.clipboard === null}
        onSelect={() => pasteClipboard(editor, diagram)}
      >
        {labels.paste}{@render shortcut("Mod+V")}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item onSelect={() => selectAllTables(editor, diagram)}>
        {labels.selectAll}{@render shortcut("Mod+A")}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => editor.fitToView()}>
        {messages.fitToView}{@render shortcut("Shift+1")}
      </DropdownMenu.Item>
    {/if}
  </DropdownMenu.Content>
</DropdownMenu.Root>
