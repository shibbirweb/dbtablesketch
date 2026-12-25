<script lang="ts">
  // Help > Keyboard shortcuts and Ctrl/Cmd+/ (NV-11.1): every shortcut by area, the design
  // preview's list (owner, 2026-12-02), written the way this platform writes keys. Shared by the
  // preview and the real editor.
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  let {
    isOpen,
    onOpenChange,
    hasSaveAs = true,
  }: {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    /** False where the server keeps the diagrams: its only save place, so there is no Save as. */
    hasSaveAs?: boolean;
  } = $props();

  const labels = editorMessages.shortcutsSheet;
  const saveAsKeys = "Mod+Shift+S";
</script>

<Dialog.Root open={isOpen} {onOpenChange}>
  <Dialog.Content class="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground"
        >{labels.description}</Dialog.Description
      >
    </Dialog.Header>
    <div class="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      {#each labels.sections as section (section.title)}
        <section aria-label={section.title}>
          <h3 class="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {section.title}
          </h3>
          <dl class="space-y-1 text-sm">
            {#each section.shortcuts.filter(([keys]) => hasSaveAs || keys !== saveAsKeys) as [keys, action] (action)}
              <div class="flex items-baseline justify-between gap-3">
                <dt>{action}</dt>
                <dd class="shrink-0 font-mono text-xs">
                  {#each keys.split(" or ") as keyChoice, choiceIndex (keyChoice)}
                    {#if choiceIndex > 0}<span class="px-1 text-muted-foreground">{labels.or}</span
                      >{/if}<kbd class="rounded border bg-muted px-1.5 py-0.5"
                      >{formatShortcut(keyChoice)}</kbd
                    >
                  {/each}
                </dd>
              </div>
            {/each}
          </dl>
        </section>
      {/each}
    </div>
  </Dialog.Content>
</Dialog.Root>
