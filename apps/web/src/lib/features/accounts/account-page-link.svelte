<script lang="ts">
  // A line under an account form that links to another page a signed-out visitor may open, such as
  // "No account yet? Create an account" on /login.
  import { resolve } from "$app/paths";

  import { startPagePath } from "#lib/server-api/page-after-sign-in.ts";

  type Props = {
    /** The words before the link, if any. */
    prompt?: string;
    /** The page to open. */
    page: "/login" | "/sign-up" | "/draw";
    label: string;
    /** The page to open after signing in or up, which the linked page keeps (PG-03.1). */
    next?: string | null;
  };

  let { prompt, page, label, next = null }: Props = $props();

  const address = $derived(
    next === null || next === startPagePath
      ? resolve(page)
      : `${resolve(page)}?next=${encodeURIComponent(next)}`,
  );
</script>

<p class="text-center text-sm text-muted-foreground">
  {#if prompt}
    {prompt}
  {/if}
  <!-- eslint-disable svelte/no-navigation-without-resolve -- the resolved page with its query -->
  <a
    href={address}
    class="font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >{label}</a
  >
  <!-- eslint-enable svelte/no-navigation-without-resolve -->
</p>
