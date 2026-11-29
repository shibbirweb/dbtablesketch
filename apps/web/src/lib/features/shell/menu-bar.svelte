<script lang="ts">
  // The menu bar (NV-05): File, Edit, View and Help. Every item shows its shortcut and is disabled
  // when it is not available (NV-05.2); View > Theme picks System, Light or Dark (TH-01.1). In the
  // design preview, items the editor does not run yet say so in a toast; in Phase 1 the items
  // come from the CommandRegistry (11-ui-architecture.md, Commands, menus and shortcuts).
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import { resetMode, setMode, userPrefersMode } from "@dbtablesketch/ui/theme.js";
  import { MediaQuery } from "svelte/reactivity";

  import { docsUrl } from "#lib/app-info.ts";
  import { useDiagramCommands } from "#lib/features/diagrams/diagram-commands.ts";
  import {
    addColumnToSelectedTable,
    addIndexToSelectedTable,
    addNoteAtViewCenter,
    addTableAtViewCenter,
    deleteSelection,
    groupSelection,
  } from "#lib/features/design-preview/editor-actions.ts";
  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import {
    exportFormatCategories,
    exportFormatsIn,
    isExportFormatId,
  } from "#lib/features/import-export/export-formats.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { formatShortcut } from "./shortcut-format.ts";

  type MenuItem =
    | {
        label: string;
        shortcut?: string;
        isAvailable?: boolean;
        run?: () => void;
      }
    | "separator"
    | "exportSubmenu";

  type ThemeChoice = "system" | "light" | "dark";

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const diagramCommands = useDiagramCommands();
  // A real document's undo and redo run in the core; the sample keeps the preview's history.
  const documentHistory = diagramCommands?.history ?? null;
  const hasSelection = $derived(editor.selection !== null);
  const hasTableSelected = $derived(editor.selectedTableId !== null);
  const menuLabels = messages.menus;

  function showNotBuiltYet() {
    toast(messages.notBuiltYet);
  }

  const fileMenu = $derived<MenuItem[]>([
    { label: menuLabels.newDiagram, shortcut: "Mod+Alt+N" },
    {
      label: menuLabels.open,
      shortcut: "Mod+O",
      run: diagramCommands && (() => void diagramCommands.open()),
    },
    "separator",
    { label: menuLabels.import, shortcut: "Mod+I" },
    "exportSubmenu",
    "separator",
    {
      label: menuLabels.save,
      shortcut: "Mod+S",
      isAvailable: diagramCommands?.canSave(),
      run: diagramCommands && (() => void diagramCommands.save()),
    },
    {
      label: menuLabels.saveToFile,
      shortcut: "Mod+Shift+S",
      isAvailable: diagramCommands?.canSave(),
      run: diagramCommands && (() => void diagramCommands.saveToFile()),
    },
    {
      label: menuLabels.makeCopy,
      isAvailable: diagramCommands ? diagramCommands.canMakeCopy() : undefined,
      run: diagramCommands && (() => void diagramCommands.makeCopy()),
    },
    "separator",
    {
      label: menuLabels.diagramSettings,
      shortcut: "Mod+,",
      isAvailable: diagramCommands?.canSave(),
      run: diagramCommands && (() => diagramCommands.openSettings()),
    },
  ]);

  const editMenu = $derived<MenuItem[]>([
    {
      label: menuLabels.undo,
      shortcut: "Mod+Z",
      isAvailable: documentHistory ? documentHistory.canUndo() : diagram.canUndo,
      run: () => (documentHistory ? void documentHistory.undo() : diagram.undo()),
    },
    {
      label: menuLabels.redo,
      shortcut: "Mod+Shift+Z",
      isAvailable: documentHistory ? documentHistory.canRedo() : diagram.canRedo,
      run: () => (documentHistory ? void documentHistory.redo() : diagram.redo()),
    },
    "separator",
    { label: menuLabels.addTable, shortcut: "T", run: () => addTableAtViewCenter(editor, diagram) },
    {
      label: menuLabels.addColumn,
      shortcut: "Mod+Enter",
      isAvailable: hasTableSelected,
      run: () => addColumnToSelectedTable(editor, diagram),
    },
    {
      label: menuLabels.addIndex,
      shortcut: "Mod+'",
      isAvailable: hasTableSelected,
      run: () => addIndexToSelectedTable(editor, diagram),
    },
    { label: menuLabels.addNote, shortcut: "N", run: () => addNoteAtViewCenter(editor, diagram) },
    {
      label: menuLabels.group,
      shortcut: "Mod+G",
      isAvailable: hasTableSelected,
      run: () => groupSelection(editor, diagram),
    },
    "separator",
    { label: menuLabels.cut, shortcut: "Mod+X", isAvailable: false },
    { label: menuLabels.copy, shortcut: "Mod+C", isAvailable: false },
    { label: menuLabels.paste, shortcut: "Mod+V", isAvailable: false },
    { label: menuLabels.duplicate, shortcut: "Mod+D", isAvailable: false },
    "separator",
    { label: menuLabels.search, shortcut: "Mod+F", run: () => editor.focusTableSearch() },
    "separator",
    {
      label: menuLabels.delete,
      shortcut: "Delete",
      isAvailable: hasSelection,
      run: () => deleteSelection(editor, diagram),
    },
  ]);

  const viewMenu = $derived<MenuItem[]>([
    { label: messages.zoomIn, shortcut: "=", run: () => editor.zoomIn() },
    { label: messages.zoomOut, shortcut: "-", run: () => editor.zoomOut() },
    { label: messages.resetZoom, shortcut: "Mod+0", run: () => editor.resetZoom() },
    { label: messages.fitToView, shortcut: "Shift+1", run: () => editor.fitToView() },
    "separator",
    {
      label: editor.isSnapToGridOn ? menuLabels.turnSnapOff : menuLabels.turnSnapOn,
      run: () => editor.toggleSnapToGrid(),
    },
    {
      label: editor.areCommentsShown ? menuLabels.hideComments : menuLabels.showComments,
      run: () => editor.toggleComments(),
    },
    {
      label: editor.isMinimapOpen ? menuLabels.hideMinimap : menuLabels.showMinimap,
      shortcut: "Alt+M",
      run: () => editor.toggleMinimap(),
    },
    {
      label: menuLabels.fullscreen,
      shortcut: "F11",
      run: () => void document.documentElement.requestFullscreen?.(),
    },
    "separator",
    {
      label: messages.toggleLeftPanel,
      shortcut: "Mod+Shift+\\",
      run: () => editor.toggleLeftPanel(),
    },
    {
      label: messages.toggleRightPanel,
      run: () => editor.setRightPanelOpen(!editor.isRightPanelOpen),
    },
  ]);

  const helpMenu: MenuItem[] = [
    { label: menuLabels.keyboardShortcuts, shortcut: "Mod+/" },
    { label: menuLabels.docs, run: () => window.open(docsUrl, "_blank", "noopener") },
    { label: menuLabels.about },
  ];

  const menus = $derived([
    { label: menuLabels.file, items: fileMenu },
    { label: menuLabels.edit, items: editMenu },
    { label: menuLabels.view, items: viewMenu, hasThemeChoice: true },
    { label: menuLabels.help, items: helpMenu },
  ]);

  const themeChoices: ThemeChoice[] = ["system", "light", "dark"];

  const exportLabels = messages.exportDialog;
  /** Below the sm breakpoint a submenu cannot fit beside its menu. */
  const isNarrowScreen = new MediaQuery("max-width: 639px");

  function openExport(formatId?: string) {
    editor.openExport(isExportFormatId(formatId) ? formatId : undefined);
  }

  function chooseTheme(choice: string) {
    if (choice === "system") {
      resetMode();
    } else {
      setMode(choice as "light" | "dark");
    }
  }
</script>

<nav aria-label={messages.menuBar} class="flex items-center">
  {#each menus as menu (menu.label)}
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        class="rounded px-2 py-1 text-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none data-[state=open]:bg-accent data-[state=open]:text-foreground"
      >
        {menu.label}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content class="w-64">
        {#each menu.items as item, index (typeof item === "string" ? `${item}-${index}` : item.label)}
          {#if item === "separator"}
            <DropdownMenu.Separator />
          {:else if item === "exportSubmenu"}
            <!-- File > Export (EX-11): Export... opens the dialog on the last format used; each
                 format opens it with that format picked. On a phone there is no room beside the
                 File menu, so the list opens below the Export row and scrolls. -->
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger>{menuLabels.export}</DropdownMenu.SubTrigger>
              <DropdownMenu.SubContent
                side={isNarrowScreen.current ? "bottom" : "right"}
                class="max-h-[min(32rem,var(--bits-dropdown-menu-content-available-height))] w-60 overflow-auto"
              >
                <DropdownMenu.Item onSelect={() => openExport()}>
                  {menuLabels.exportWithLastFormat}
                  <DropdownMenu.Shortcut class="font-mono tracking-normal">
                    {formatShortcut("Mod+E")}
                  </DropdownMenu.Shortcut>
                </DropdownMenu.Item>
                {#each exportFormatCategories as category (category)}
                  <DropdownMenu.Separator />
                  <DropdownMenu.Group>
                    <DropdownMenu.GroupHeading>
                      {exportLabels.categories[category]}
                    </DropdownMenu.GroupHeading>
                    {#each exportFormatsIn(category) as format (format.id)}
                      <DropdownMenu.Item onSelect={() => openExport(format.id)}>
                        {exportLabels.formats[format.id as keyof typeof exportLabels.formats]}
                      </DropdownMenu.Item>
                    {/each}
                  </DropdownMenu.Group>
                {/each}
              </DropdownMenu.SubContent>
            </DropdownMenu.Sub>
          {:else}
            <DropdownMenu.Item
              disabled={item.isAvailable === false}
              onSelect={item.run ?? showNotBuiltYet}
            >
              {item.label}
              {#if item.shortcut}
                <DropdownMenu.Shortcut class="font-mono tracking-normal">
                  {formatShortcut(item.shortcut)}
                </DropdownMenu.Shortcut>
              {/if}
            </DropdownMenu.Item>
          {/if}
        {/each}
        {#if menu.hasThemeChoice}
          <DropdownMenu.Separator />
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger>{menuLabels.theme}</DropdownMenu.SubTrigger>
            <DropdownMenu.SubContent class="w-36">
              <DropdownMenu.RadioGroup value={userPrefersMode.current} onValueChange={chooseTheme}>
                {#each themeChoices as themeChoice (themeChoice)}
                  <DropdownMenu.RadioItem value={themeChoice}>
                    {messages.themeChoices[themeChoice]}
                  </DropdownMenu.RadioItem>
                {/each}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.SubContent>
          </DropdownMenu.Sub>
        {/if}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  {/each}
</nav>
