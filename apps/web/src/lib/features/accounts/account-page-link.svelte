<script lang="ts">
  // A line under an account form that links to another account page, such as "No account yet?
  // Create an account" on /login.
  import { resolve } from "$app/paths";

  type Props = {
    /** The words before the link, if any. */
    prompt?: string;
    /** The account page to open. */
    page: "/login" | "/sign-up";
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
