<script lang="ts">
  // One labelled field of the setup and sign-in forms: the shared Label and Input, an optional
  // hint and the server's error for the field under it, tied to the input for screen readers.
  import type { HTMLInputAttributes } from "svelte/elements";

  import { Input } from "@dbtablesketch/ui/components/ui/input/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  type Props = {
    /** The input's id; the hint and error ids are built from it. */
    id: string;
    label: string;
    value: string;
    type?: "text" | "email" | "password";
    autocomplete: HTMLInputAttributes["autocomplete"];
    hint?: string;
    /** The field's error message, shown under it and marking the input invalid. */
    error?: string | null;
    isDisabled?: boolean;
    /** The input element, for moving focus to it. */
    input?: HTMLInputElement | null;
  };

  let {
    id,
    label,
    value = $bindable(),
    type = "text",
    autocomplete,
    hint,
    error = null,
    isDisabled = false,
    input = $bindable(null),
  }: Props = $props();

  const hintId = $derived(`${id}-hint`);
  const errorId = $derived(`${id}-error`);
  const describedBy = $derived(
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined,
  );
</script>

<div class="grid gap-1.5">
  <Label for={id}>{label}</Label>
  <Input
    {id}
    name={id}
    {type}
    bind:value
    bind:ref={input}
    {autocomplete}
    spellcheck="false"
    disabled={isDisabled}
    aria-invalid={error ? "true" : undefined}
    aria-describedby={describedBy}
  />
  {#if hint}
    <p id={hintId} class="text-xs text-muted-foreground">{hint}</p>
  {/if}
  {#if error}
    <p id={errorId} class="text-sm text-destructive" data-field-error={id}>{error}</p>
  {/if}
</div>
