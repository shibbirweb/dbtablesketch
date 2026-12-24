<script lang="ts">
  // The Public badge beside a public diagram's name in the editor's top bar (DM-09.1, DM-09.2): a
  // button that opens Manage access. On a narrow screen it is only its icon, and on a phone, where
  // the name needs the room, Share alone is there.
  import GlobeIcon from "@lucide/svelte/icons/globe";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import type { DiagramAccess } from "./diagram-access.svelte.ts";

  let { access }: { access: DiagramAccess } = $props();
</script>

{#if access.visibility === "public"}
  <button
    type="button"
    class="hidden shrink-0 items-center gap-1 self-center rounded-full border border-blueprint/40 bg-blueprint-soft px-1.5 py-0.5 text-xs font-medium text-blueprint hover:border-blueprint focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none sm:flex"
    aria-label={shareMessages.publicBadge}
    title={shareMessages.publicBadge}
    data-public-badge
    onclick={(event) => access.openDialog(event.currentTarget)}
  >
    <GlobeIcon aria-hidden="true" class="size-3.5" /><span class="hidden lg:inline"
      >{shareMessages.visibility.public}</span
    >
  </button>
{/if}
