<script lang="ts">
  // The import dialog's steps in order, with the open one marked (IM-14.1).
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import { importSteps, type ImportStep } from "./import-flow.svelte.ts";

  type Props = { step: ImportStep };

  let { step }: Props = $props();
  const labels = editorMessages.importDialog;
  const openStepIndex = $derived(importSteps.indexOf(step));
</script>

<ol aria-label={labels.steps} class="flex items-center gap-2 border-b px-4 py-2.5 text-sm">
  {#each importSteps as listedStep, index (listedStep)}
    <li
      class={[
        "flex items-center gap-1.5 not-last:after:ml-0.5 not-last:after:h-px not-last:after:w-3 not-last:after:bg-border sm:not-last:after:w-8",
        index === openStepIndex ? "font-medium" : "text-muted-foreground",
      ]}
      aria-current={index === openStepIndex ? "step" : undefined}
    >
      <span
        aria-hidden="true"
        class={[
          "flex size-5 items-center justify-center rounded-full border text-xs",
          index === openStepIndex && "border-primary bg-primary text-primary-foreground",
        ]}
      >
        {index + 1}
      </span>
      <span>{labels.stepNames[listedStep]}</span>
    </li>
  {/each}
</ol>
