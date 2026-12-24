<script lang="ts">
  // Docs in the top bar, beside the view switch (DC-07.1), shared by the design preview and the real
  // editor. A link, so it can open in a tab of its own; on a phone it is only in the View menu.
  import BookOpenTextIcon from "@lucide/svelte/icons/book-open-text";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  /** The docs' address, resolved. */
  let { docsAddress }: { docsAddress: string } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the address is given resolved -->
<a
  href={docsAddress}
  class="mr-1 hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none md:flex"
  title={editorMessages.docs.hint}
  aria-label={editorMessages.docs.open}
>
  <BookOpenTextIcon aria-hidden="true" class="size-3.5" /><span class="hidden lg:inline"
    >{editorMessages.docs.open}</span
  >
</a>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
