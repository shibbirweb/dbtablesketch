<script lang="ts">
  // The small square marks at a selected table's corners, as the design preview draws them
  // (CV-19.2). They only show the selection for now; resizing from them comes with TB-11.3.
  const corners = ["-left-1 -top-1", "-right-1 -top-1", "-left-1 -bottom-1", "-right-1 -bottom-1"];
</script>

{#each corners as corner (corner)}
  <span
    aria-hidden="true"
    class="pointer-events-none absolute size-2 rounded-[2px] border border-blueprint bg-card {corner}"
    data-table-corner-mark
  ></span>
{/each}
