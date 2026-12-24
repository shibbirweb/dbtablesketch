<script lang="ts">
  // A line under an account form that links to another page a signed-out visitor may open, such as
  // "No account yet? Create an account" on /login.
  import { resolve } from "$app/paths";

  type Props = {
    /** The words before the link, if any. */
    prompt?: string;
    /** The page to open. */
    page: "/login" | "/sign-up" | "/draw";
    label: string;
  };

  let { prompt, page, label }: Props = $props();
</script>

<p class="text-center text-sm text-muted-foreground">
  {#if prompt}
    {prompt}
  {/if}
  <a
    href={resolve(page)}
    class="font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >{label}</a
  >
</p>
