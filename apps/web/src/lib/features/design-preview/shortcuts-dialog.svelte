<script lang="ts">
  // Help > Keyboard shortcuts and Ctrl/Cmd+/ (feature 20): every shortcut of the preview, by
  // area, written the way this platform writes keys.
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";

  const editor = useEditorPreviewState();
  const labels = messages.shortcutsSheet;
</script>

<Dialog.Root
  open={editor.isShortcutsDialogOpen}
  onOpenChange={(open) => (editor.isShortcutsDialogOpen = open)}
>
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
            {#each section.shortcuts as [keys, action] (action)}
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
