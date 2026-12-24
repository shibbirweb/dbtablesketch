<script lang="ts">
  // The playground's table cap on /settings/instance (PG-02.1): a number, or nothing for no limit.
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    /** The setting's key in the API, which names its error too. */
    settingKey: string;
    error?: string;
    /** As it is typed. */
    text: string;
    onChange: () => void;
    isDisabled: boolean;
  };

  let { settingKey, error, text = $bindable(), onChange, isDisabled }: Props = $props();
  const labels = messages.settingsPages;
</script>

<div class="grid gap-1.5">
  <div class="flex items-center justify-between gap-4">
    <label class="text-sm font-medium" for="playground-table-cap">
      {labels.playgroundTableCapLabel}
    </label>
    <input
      id="playground-table-cap"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      class="h-9 w-24 shrink-0 rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      bind:value={text}
      oninput={onChange}
      disabled={isDisabled}
      aria-describedby={error
        ? "playground-table-cap-hint playground-table-cap-error"
        : "playground-table-cap-hint"}
      aria-invalid={error ? "true" : undefined}
    />
  </div>
  <p id="playground-table-cap-hint" class="text-xs text-muted-foreground">
    {labels.playgroundTableCapHint}
  </p>
  {#if error}
    <p
      id="playground-table-cap-error"
      class="text-sm text-destructive"
      data-field-error={settingKey}
    >
      {error}
    </p>
  {/if}
</div>
