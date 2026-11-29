<script lang="ts">
  // The DBTableSketch mark, the same as the website's: a table card with its header row, a column
  // divider and an amber key dot, in blueprint blue. Decorative; the name sits beside it or in the
  // link's label.
  let { class: className = "size-7" }: { class?: string } = $props();
</script>

<span
  aria-hidden="true"
  class="inline-flex shrink-0 items-center justify-center rounded-md bg-blueprint text-background {className}"
>
  <svg viewBox="0 0 32 32" class="size-full">
    <rect
      x="6.5"
      y="7.5"
      width="19"
      height="17"
      rx="2"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    />
    <path d="M6.5 12.5h19M13 12.5v12" stroke="currentColor" stroke-width="2" />
    <circle cx="9.75" cy="16.5" r="1.6" fill="var(--key)" />
  </svg>
</span>
