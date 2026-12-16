<script lang="ts">
  // The source link in a page's footer (SV-09.2): in server mode the dashboard, /setup, /login and
  // /sign-up show it, so a visitor who has not signed in can reach the running server's source,
  // as the AGPL asks. The link is the shared one (source-link.svelte.ts); `children` is the
  // footer's other text, shown before the link.
  import type { Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import { useSourceLink } from "./source-link.svelte.ts";

  let { class: className = "", children }: { class?: string; children?: Snippet } = $props();

  const sourceLink = useSourceLink();
</script>

<footer
  class={["flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground", className]}
  data-testid="source-code-footer"
>
  {@render children?.()}
  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an external address -->
  <a
    class="underline underline-offset-4 hover:text-foreground"
    href={sourceLink.url}
    target="_blank"
    rel="external noopener">{messages.sourceCode}</a
  >
</footer>
