<script lang="ts">
  // Share in the editor's top bar (SH-02.1), shared by the design preview and the real editor:
  // Manage access, and what a public diagram can be shared with. While the diagram is private those
  // entries are disabled and a line below them says why. There is none for a diagram that is not on
  // the server. On a narrow screen the button is only its icon. Copy as Markdown and Embed open
  // dialogs that are loaded the first time.
  import ShareIcon from "@lucide/svelte/icons/share-2";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import type { DiagramAccess } from "./diagram-access.svelte.ts";
  import { copyShareLink, shareLinkOf } from "./share-link.ts";

  type Props = {
    access: DiagramAccess;
    diagramName: string;
    /** What the Embed dialog's preview frames in the design preview, which has no real embed. */
    embedPreviewAddress?: string;
  };

  let { access, diagramName, embedPreviewAddress }: Props = $props();

  const menuId = $props.id();
  const reasonId = `${menuId}-reason`;
  let shareButton = $state<HTMLElement | null>(null);
  let EmbedDialog = $state.raw<typeof import("./embed-dialog.svelte").default | null>(null);
  let isEmbedDialogOpen = $state(false);
  let MarkdownDialog = $state.raw<typeof import("./copy-as-markdown-dialog.svelte").default | null>(
    null,
  );
  let isMarkdownDialogOpen = $state(false);

  const disabledReasonId = $derived(access.visibility === "private" ? reasonId : undefined);

  async function copyLink() {
    if (access.shareId === null) {
      return;
    }
    if (!(await copyShareLink(shareLinkOf(access.shareId)))) {
      // Its field has the link to copy by hand.
      access.openDialog(shareButton);
    }
  }

  async function openMarkdownDialog() {
    try {
      MarkdownDialog ??= (await import("./copy-as-markdown-dialog.svelte")).default;
      isMarkdownDialogOpen = true;
    } catch {
      toast.error(shareMessages.markdown.notLoaded, { description: shareMessages.tryAgain });
    }
  }

  async function openEmbedDialog() {
    try {
      EmbedDialog ??= (await import("./embed-dialog.svelte")).default;
      isEmbedDialogOpen = true;
    } catch {
      toast.error(shareMessages.embed.notLoaded, { description: shareMessages.tryAgain });
    }
  }
</script>

{#if access.visibility !== null}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger
      bind:ref={shareButton}
      class="mr-1 flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none data-[state=open]:bg-accent data-[state=open]:text-foreground xl:px-2.5"
      aria-label={shareMessages.share}
      title={shareMessages.share}
      data-share-button
    >
      <ShareIcon aria-hidden="true" class="size-3.5" /><span class="hidden xl:inline"
        >{shareMessages.share}</span
      >
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="w-60" aria-describedby={disabledReasonId}>
      <DropdownMenu.Item onSelect={() => access.openDialog(shareButton)}>
        {shareMessages.manageAccess}
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item
        disabled={access.shareId === null}
        aria-describedby={disabledReasonId}
        onSelect={() => void copyLink()}
      >
        {shareMessages.copyLink}
      </DropdownMenu.Item>
      <DropdownMenu.Item
        disabled={access.shareId === null}
        aria-describedby={disabledReasonId}
        onSelect={() => void openMarkdownDialog()}
      >
        {shareMessages.markdown.menuItem}
      </DropdownMenu.Item>
      <DropdownMenu.Item
        disabled={access.shareId === null}
        aria-describedby={disabledReasonId}
        onSelect={() => void openEmbedDialog()}
      >
        {shareMessages.embed.menuItem}
      </DropdownMenu.Item>
      {#if disabledReasonId !== undefined}
        <div id={reasonId} class="px-1.5 py-1 text-xs text-muted-foreground">
          {shareMessages.publicFirst}
        </div>
      {/if}
    </DropdownMenu.Content>
  </DropdownMenu.Root>
  {#if MarkdownDialog !== null && access.shareId !== null}
    <MarkdownDialog
      isOpen={isMarkdownDialogOpen}
      onClose={() => (isMarkdownDialogOpen = false)}
      shareId={access.shareId}
      {diagramName}
      opener={shareButton}
    />
  {/if}
  {#if EmbedDialog !== null && access.shareId !== null}
    <EmbedDialog
      isOpen={isEmbedDialogOpen}
      onClose={() => (isEmbedDialogOpen = false)}
      shareId={access.shareId}
      {diagramName}
      previewAddress={embedPreviewAddress}
      opener={shareButton}
    />
  {/if}
{/if}
