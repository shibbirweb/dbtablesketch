<script lang="ts">
  // Said on the canvas while the schema waits for the errors in the code (CM-04.7), under the add
  // toolbar, whose buttons are disabled then. Tables behind it can still be reached.
  let { reason }: { reason: string } = $props();
</script>

<p
  data-testid="schema-pause-notice"
  class="pointer-events-none absolute top-15 left-1/2 z-20 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-md border bg-card px-2.5 py-1 text-xs text-muted-foreground shadow-sm"
>
  {reason}
</p>
