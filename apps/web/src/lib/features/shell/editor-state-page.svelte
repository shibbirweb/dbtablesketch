<script lang="ts">
  // The page shown in place of a diagram while it opens and when it cannot: what happened, what
  // to do about it, and the way back to the diagram list. The editor and a version's page
  // (VH-03.3) use it.
  import type { Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  type Props = {
    /** What is wrong; without it the diagram is still opening. */
    problem?: { title: string; text: string | null } | null;
    /** Shown between the text and the link back. */
    children?: Snippet;
  };

  let { problem = null, children }: Props = $props();

  const place = useDiagramPlace();
</script>

<main class="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
  {#if problem === null}
    <p class="text-muted-foreground" role="status">{messages.editorStates.loading}</p>
  {:else}
    <h1 class="text-xl font-semibold" data-testid="editor-problem">{problem.title}</h1>
    <p class="max-w-md text-sm text-muted-foreground">{problem.text}</p>
    {@render children?.()}
    <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
    <a
      href={place.listPath}
      class="text-sm text-blueprint underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      {messages.editorStates.backToList}
    </a>
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  {/if}
</main>
