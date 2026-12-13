<script lang="ts">
  // A form's error that belongs to no one field, such as a wrong password or a lost connection,
  // announced as it appears.
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";

  let { lines }: { lines: string[] } = $props();
</script>

<div
  class="flex gap-2.5 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
  role="alert"
  data-testid="form-problem"
>
  <TriangleAlertIcon aria-hidden="true" class="mt-0.5 size-4 shrink-0 text-destructive" />
  <div class="grid gap-1">
    {#each lines as line (line)}
      <p>{line}</p>
    {/each}
  </div>
</div>
