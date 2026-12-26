<script lang="ts">
  // The menu bar (NV-05): File, Edit, View and Help, built from the CommandRegistry
  // (11-ui-architecture.md, Commands, menus and shortcuts). Every item shows its shortcut and is
  // disabled when it is not available (NV-05.2); an editor that does not register a command
  // leaves its item out. View > Theme picks System, Light or Dark (TH-01.1). An item registered
  // without a `run` says it is not built yet (the design preview). File > Open becomes a submenu
  // (This device, Browser) once an editor registers `file.openFromBrowser`, a linked diagram's
  // file name heads the File menu, and a command with `isChecked` shows a check mark (PG-09.8,
  // PG-09.10, PG-17.2; D7 of the saving plan).
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import { resetMode, setMode, userPrefersMode } from "@dbtablesketch/ui/theme.js";
  import { MediaQuery } from "svelte/reactivity";

  import { useCommandRegistry, type CommandId } from "#lib/commands/command-registry.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import {
    exportFormatCategories,
    exportFormatsIn,
    isExportFormatId,
  } from "#lib/features/import-export/export-formats.ts";
  import type { DiagramSwitch } from "#lib/features/diagrams/diagram-switch.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import SwitchDiagramSubmenu from "./switch-diagram-submenu.svelte";

  type MenuItem =
    | {
        id: CommandId;
        label: string;
        shortcut?: string;
        isAvailable: boolean;
        isChecked?: boolean;
        closesMenu?: boolean;
        run?: () => void;
      }
    | { kind: "heading"; label: string }
    | "separator"
    | "exportSubmenu"
    | "openSubmenu"
    | "switchSubmenu";

  type CommandItem = Exclude<MenuItem, string | { kind: "heading" }>;

  type ThemeChoice = "system" | "light" | "dark";

  /** `diagramSwitch` adds File > Switch diagram (NV-08.1), where the page has other diagrams. */
  let { diagramSwitch }: { diagramSwitch?: DiagramSwitch } = $props();

  const commands = useCommandRegistry();
  const layout = useLayoutState();
  const menuLabels = messages.menus;

  const menuCommandIds: Record<
    "file" | "edit" | "view" | "help",
    (CommandId | "|" | "switchSubmenu")[]
  > = {
    file: [
      "file.linkedFile",
      "|",
      "file.new",
      "file.open",
      "switchSubmenu",
      "|",
      "file.import",
      "file.export",
      "|",
      "file.save",
      "file.saveAs",
      "file.saveToAccount",
      "file.autosave",
      "file.unlinkFile",
      "file.makeCopy",
      "file.tagVersion",
      "file.versionHistory",
      "|",
      "file.settings",
      "file.preferences",
      "file.close",
    ],
    edit: [
      "edit.undo",
      "edit.redo",
      "|",
      "edit.addTable",
      "edit.addColumn",
      "edit.addIndex",
      "edit.addNote",
      "edit.group",
      "|",
      "edit.cut",
      "edit.copy",
      "edit.paste",
      "edit.duplicate",
      "edit.selectAll",
      "|",
      "edit.search",
      "|",
      "edit.delete",
    ],
    view: [
      "view.canvas",
      "view.code",
      "view.split",
      "view.docs",
      "|",
      "view.zoomIn",
      "view.zoomOut",
      "view.resetZoom",
      "view.fitToView",
      "view.zoomToSelection",
      "|",
      "view.snapToGrid",
      "view.gridStyle",
      "view.comments",
      "view.collapseAllTables",
      "view.expandAllTables",
      "view.minimap",
      "view.fullscreen",
      "view.memoryPanel",
      "|",
      "view.leftPanel",
      "view.rightPanel",
    ],
    help: ["help.keyboardShortcuts", "help.docs", "help.about"],
  };

  function showNotBuiltYet() {
    toast(messages.notBuiltYet);
  }

  function commandItem(commandId: CommandId): CommandItem | null {
    const command = commands.find(commandId);
    if (!command) {
      return null;
    }
    return {
      id: command.id,
      label: command.label,
      shortcut: command.shortcut,
      isAvailable: (command.isAvailable?.() ?? true) && (command.isEnabledInMenus?.() ?? true),
      isChecked: command.isChecked?.(),
      closesMenu: command.closesMenu,
      run: command.run,
    };
  }

  /** Export...'s shortcut, from the page's command; the preview's has none, so its Mod+E. */
  const exportShortcut = $derived(commands.find("file.export")?.shortcut ?? "Mod+E");

  /** The two choices of File > Open (D7): This device... and Browser... */
  const openChoices = $derived(
    (["file.open", "file.openFromBrowser"] as const)
      .map((commandId) => commandItem(commandId))
      .filter((item) => item !== null),
  );

  /** The registered commands of a menu, with separators only between groups that have items. */
  function menuItems(commandIds: (CommandId | "|" | "switchSubmenu")[]): MenuItem[] {
    const items: MenuItem[] = [];
    for (const commandId of commandIds) {
      if (commandId === "|") {
        if (items.length > 0 && items.at(-1) !== "separator") {
          items.push("separator");
        }
        continue;
      }
      if (commandId === "switchSubmenu") {
        if (diagramSwitch) {
          items.push(commandId);
        }
        continue;
      }
      const command = commands.find(commandId);
      if (!command) {
        continue;
      }
      if (commandId === "file.linkedFile") {
        if (command.isAvailable?.() ?? true) {
          items.push({ kind: "heading", label: command.label });
        }
        continue;
      }
      if (commandId === "file.export") {
        items.push("exportSubmenu");
        continue;
      }
      if (commandId === "file.open" && commands.find("file.openFromBrowser")) {
        items.push("openSubmenu");
        continue;
      }
      const item = commandItem(commandId);
      if (item) {
        items.push(item);
      }
    }
    return items.at(-1) === "separator" ? items.slice(0, -1) : items;
  }

  const menus = $derived([
    { label: menuLabels.file, items: menuItems(menuCommandIds.file) },
    { label: menuLabels.edit, items: menuItems(menuCommandIds.edit) },
    { label: menuLabels.view, items: menuItems(menuCommandIds.view), hasThemeChoice: true },
    { label: menuLabels.help, items: menuItems(menuCommandIds.help) },
  ]);

  const themeChoices: ThemeChoice[] = ["system", "light", "dark"];

  const exportLabels = editorMessages.exportDialog;
  /** Below the sm breakpoint a submenu cannot fit beside its menu. */
  const isNarrowScreen = new MediaQuery("max-width: 639px");

  function openExport(formatId?: string) {
    layout.openExport(isExportFormatId(formatId) ? formatId : undefined);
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
        {#each menu.items as item, index (typeof item === "string" ? `${item}-${index}` : "id" in item ? item.id : `heading-${index}`)}
          {#if item === "separator"}
            <DropdownMenu.Separator />
          {:else if typeof item !== "string" && !("id" in item)}
            <!-- A linked diagram's file name (PG-09.8). -->
            <DropdownMenu.Label
              class="truncate font-mono text-xs font-normal text-muted-foreground"
              data-linked-file
              title={item.label}
            >
              {item.label}
            </DropdownMenu.Label>
          {:else if item === "openSubmenu"}
            <!-- File > Open (PG-09.10, D7): a file from this device or a diagram saved in this
                 browser. -->
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger>{menuLabels.open}</DropdownMenu.SubTrigger>
              <DropdownMenu.SubContent
                side={isNarrowScreen.current ? "bottom" : "right"}
                class="w-56"
              >
                {#each openChoices as choice (choice.id)}
                  <DropdownMenu.Item
                    disabled={choice.isAvailable === false}
                    onSelect={choice.run ?? showNotBuiltYet}
                  >
                    {choice.label}
                    {#if choice.shortcut}
                      <DropdownMenu.Shortcut class="font-mono tracking-normal">
                        {formatShortcut(choice.shortcut)}
                      </DropdownMenu.Shortcut>
                    {/if}
                  </DropdownMenu.Item>
                {/each}
              </DropdownMenu.SubContent>
            </DropdownMenu.Sub>
          {:else if item === "switchSubmenu"}
            {#if diagramSwitch}
              <SwitchDiagramSubmenu
                {diagramSwitch}
                side={isNarrowScreen.current ? "bottom" : "right"}
              />
            {/if}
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
                    {formatShortcut(exportShortcut)}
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
          {:else if item.isChecked !== undefined}
            <DropdownMenu.CheckboxItem
              checked={item.isChecked}
              closeOnSelect={item.closesMenu}
              disabled={item.isAvailable === false}
              onCheckedChange={() => (item.run ?? showNotBuiltYet)()}
            >
              {item.label}
              {#if item.shortcut}
                <DropdownMenu.Shortcut class="font-mono tracking-normal">
                  {formatShortcut(item.shortcut)}
                </DropdownMenu.Shortcut>
              {/if}
            </DropdownMenu.CheckboxItem>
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
