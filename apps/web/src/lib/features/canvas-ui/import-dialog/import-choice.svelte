<script lang="ts">
  // One choice of the import dialog as a card with a radio: a source, or what happens to a name
  // clash. The cards of one question share `name`, so the arrow keys move between them.
  type Props = {
    name: string;
    value: string;
    label: string;
    detail: string;
    isChosen: boolean;
    isDisabled?: boolean;
    onChoose: () => void;
  };

  let { name, value, label, detail, isChosen, isDisabled = false, onChoose }: Props = $props();
</script>

<label
  class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:checked))]:hover:bg-accent"
>
  <input
    type="radio"
    class="sr-only"
    {name}
    {value}
    checked={isChosen}
    disabled={isDisabled}
    onchange={onChoose}
  />
  <span class="font-medium">{label}</span>
  <span class="text-xs text-muted-foreground">{detail}</span>
</label>
