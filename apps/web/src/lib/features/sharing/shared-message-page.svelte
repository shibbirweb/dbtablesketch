<script lang="ts">
  // What a shared diagram's page says in place of the diagram, without anything of the app around
  // it (SH-03.7): the visitor may have no account and no diagrams to go back to.
  type Props = { title: string; text?: string };

  let { title, text }: Props = $props();
</script>

<main class="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
  <h1 class="text-xl font-semibold" data-testid="shared-message">{title}</h1>
  {#if text !== undefined}
    <p class="max-w-md text-sm wrap-anywhere text-muted-foreground">{text}</p>
  {/if}
</main>
