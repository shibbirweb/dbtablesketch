<script lang="ts">
  // One on or off instance setting on /settings/instance: its label and switch, what it does, and
  // the server's error when it refused the value.
  type Props = {
    id: string;
    /** The setting's key in the API, which names its error too. */
    settingKey: string;
    label: string;
    hint: string;
    error?: string;
    isOn: boolean;
    onChange: () => void;
    isDisabled: boolean;
  };

  let {
    id,
    settingKey,
    label,
    hint,
    error,
    isOn = $bindable(),
    onChange,
    isDisabled,
  }: Props = $props();
</script>

<div class="grid gap-1.5">
  <label class="flex cursor-pointer items-center justify-between gap-4 text-sm font-medium">
    {label}
    <input
      type="checkbox"
      role="switch"
      aria-checked={isOn}
      class="size-4 shrink-0 accent-blueprint"
      bind:checked={isOn}
      onchange={onChange}
      disabled={isDisabled}
      aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
      aria-invalid={error ? "true" : undefined}
    />
  </label>
  <p id={`${id}-hint`} class="text-xs text-muted-foreground">{hint}</p>
  {#if error}
    <p id={`${id}-error`} class="text-sm text-destructive" data-field-error={settingKey}>{error}</p>
  {/if}
</div>
