<script lang="ts">
  // The menu bar (NV-05): File, Edit, View and Help. Every item shows its shortcut and is disabled
  // when it is not available (NV-05.2); View > Theme picks System, Light or Dark (TH-01.1). In the
  // design preview, items the editor does not run yet say so in a toast; in Phase 1 the items
  // come from the CommandRegistry (11-ui-architecture.md, Commands, menus and shortcuts).
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import { resetMode, setMode, userPrefersMode } from "@dbtablesketch/ui/theme.js";

  import { docsUrl } from "#lib/app-info.ts";
  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { formatShortcut } from "./shortcut-format.ts";

  type MenuItem =
    | {
        label: string;
        shortcut?: string;
        isAvailable?: boolean;
        run?: () => void;
      }
    | "separator";

  type ThemeChoice = "system" | "light" | "dark";

  const editor = useEditorPreviewState();
  const hasSelection = $derived(editor.selectedTableId !== null);
  const menuLabels = messages.menus;

  function showNotBuiltYet() {
    toast(messages.notBuiltYet);
  }

  const fileMenu = $derived<MenuItem[]>([
    { label: menuLabels.newDiagram, shortcut: "Mod+Alt+N" },
    { label: menuLabels.open, shortcut: "Mod+O" },
    "separator",
    { label: menuLabels.import, shortcut: "Mod+I" },
    { label: menuLabels.export, shortcut: "Mod+E" },
    "separator",
    { label: menuLabels.save, shortcut: "Mod+S" },
    { label: menuLabels.saveToFile, shortcut: "Mod+Shift+S" },
    { label: menuLabels.makeCopy },
    "separator",
    { label: menuLabels.diagramSettings, shortcut: "Mod+," },
  ]);

  const editMenu = $derived<MenuItem[]>([
    { label: menuLabels.undo, shortcut: "Mod+Z", isAvailable: false },
    { label: menuLabels.redo, shortcut: "Mod+Shift+Z", isAvailable: false },
    "separator",
    { label: menuLabels.cut, shortcut: "Mod+X", isAvailable: hasSelection },
    { label: menuLabels.copy, shortcut: "Mod+C", isAvailable: hasSelection },
    { label: menuLabels.paste, shortcut: "Mod+V", isAvailable: false },
    { label: menuLabels.duplicate, shortcut: "Mod+D", isAvailable: hasSelection },
    "separator",
    { label: menuLabels.selectAll, shortcut: "Mod+A" },
    { label: menuLabels.group, shortcut: "Mod+G", isAvailable: hasSelection },
    {
      label: menuLabels.search,
      shortcut: "Mod+F",
      run: () => editor.focusTableSearch(),
    },
    "separator",
    { label: menuLabels.delete, shortcut: "Delete", isAvailable: hasSelection },
  ]);

  const viewMenu = $derived<MenuItem[]>([
    { label: messages.zoomIn, shortcut: "=", run: () => editor.zoomIn() },
    { label: messages.zoomOut, shortcut: "-", run: () => editor.zoomOut() },
    { label: messages.resetZoom, shortcut: "Mod+0", run: () => editor.resetZoom() },
    { label: messages.fitToView, shortcut: "Shift+1", run: () => editor.fitToView() },
    "separator",
    { label: menuLabels.snapToGrid },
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
        {#each menu.items as item, index (typeof item === "string" ? `separator-${index}` : item.label)}
          {#if item === "separator"}
            <DropdownMenu.Separator />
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
