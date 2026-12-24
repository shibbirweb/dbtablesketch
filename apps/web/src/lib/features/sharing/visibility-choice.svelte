<script lang="ts">
  // Private or Public, with what each means (SH-02.2): a labeled radio group, in Manage access and
  // in Diagram settings (SH-02.5).
  import GlobeIcon from "@lucide/svelte/icons/globe";
  import LockIcon from "@lucide/svelte/icons/lock";

  import { shareMessages } from "#lib/i18n/share-messages.ts";
  import type { DiagramVisibility } from "#lib/storage/server-storage.ts";

  type Props = {
    label: string;
    hint?: string;
    visibility: DiagramVisibility;
    onChoose: (visibility: DiagramVisibility) => void;
  };

  let { label, hint, visibility, onChoose }: Props = $props();

  const choiceId = $props.id();
  const choices = [
    { visibility: "private", Icon: LockIcon },
    { visibility: "public", Icon: GlobeIcon },
  ] as const;
</script>

<div
  role="radiogroup"
  aria-labelledby="{choiceId}-label"
  aria-describedby={hint === undefined ? undefined : `${choiceId}-hint`}
  class="grid gap-1.5"
>
  <span id="{choiceId}-label" class="text-sm font-medium">{label}</span>
  {#if hint !== undefined}
    <p id="{choiceId}-hint" class="-mt-1 mb-1 text-xs text-muted-foreground">{hint}</p>
  {/if}
  {#each choices as choice (choice.visibility)}
    <label
      class="flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 has-checked:border-blueprint has-checked:bg-blueprint-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
    >
      <input
        type="radio"
        name="{choiceId}-visibility"
        value={choice.visibility}
        checked={visibility === choice.visibility}
        onchange={() => onChoose(choice.visibility)}
        aria-labelledby="{choiceId}-{choice.visibility}"
        aria-describedby="{choiceId}-{choice.visibility}-hint"
        class="shrink-0 accent-(--blueprint) outline-none"
      />
      <choice.Icon aria-hidden="true" class="size-4 shrink-0" />
      <span class="grid">
        <span id="{choiceId}-{choice.visibility}" class="text-sm font-medium">
          {shareMessages.visibility[choice.visibility]}
        </span>
        <span id="{choiceId}-{choice.visibility}-hint" class="text-xs text-foreground/80">
          {shareMessages.visibilityHints[choice.visibility]}
        </span>
      </span>
    </label>
  {/each}
</div>
