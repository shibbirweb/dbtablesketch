<script lang="ts" module>
  import type { Dialect } from "@dbtablesketch/core-protocol";

  /** How a new diagram starts on the server (DM-07.1); Empty is the default. */
  export type DiagramStart = "empty" | "import_sql" | "open_file";

  export type LaunchpadChoice = {
    diagramName: string;
    dialect: Dialect;
    start: DiagramStart;
  };
</script>

<script lang="ts">
  // Server mode's New diagram, the launchpad (DM-07.1): a name, a dialect (MySQL by default) and
  // how to start, Empty, Import SQL or Open a file. Create waits for the page's answer: null once
  // the diagram is created (the page opens the editor), or the reason it was not, shown here with
  // the values kept as typed (DM-07.6).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import { newDiagramDialects } from "./create-new-diagram.ts";

  type Props = {
    isOpen: boolean;
    onClose: () => void;
    /** Resolves null when the diagram was created, or the reason it was not. */
    onCreate: (choice: LaunchpadChoice) => Promise<string | null>;
  };

  let { isOpen, onClose, onCreate }: Props = $props();
  const labels = messages.newDiagramDialog;
  const launchpadLabels = messages.launchpad;
  const diagramStarts: readonly DiagramStart[] = ["empty", "import_sql", "open_file"];

  // Each starts fresh when the dialog opens; typing and picking change them.
  let diagramName = $derived(isOpen ? labels.defaultName : "");
  let dialect = $derived.by<Dialect>(() => {
    // Reading isOpen resets the choice to the default each time the dialog opens.
    void isOpen;
    return newDiagramDialects[0];
  });
  let start = $derived.by<DiagramStart>(() => {
    void isOpen;
    return "empty";
  });
  let problem = $derived.by<string | null>(() => {
    void isOpen;
    return null;
  });
  let isCreating = $state(false);
  const canCreate = $derived(diagramName.trim() !== "" && !isCreating);

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!canCreate) {
      return;
    }
    isCreating = true;
    problem = null;
    try {
      problem = await onCreate({ diagramName, dialect, start });
    } finally {
      isCreating = false;
    }
  }
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(isOpenNow) => {
    if (!isOpenNow) {
      onClose();
    }
  }}
>
  <Dialog.Content>
    <form class="grid gap-4" onsubmit={create}>
      <Dialog.Header>
        <Dialog.Title>{launchpadLabels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {launchpadLabels.description}
        </Dialog.Description>
      </Dialog.Header>
      <label class="grid gap-1.5">
        <span class="text-sm font-medium">{labels.nameLabel}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="text"
          bind:value={diagramName}
          autofocus
          autocomplete="off"
          spellcheck="false"
          maxlength="200"
          class="h-9 w-full rounded-md border bg-background px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        />
      </label>
      <fieldset class="grid gap-1.5">
        <legend class="mb-1.5 text-sm font-medium">{labels.dialectLabel}</legend>
        <div class="flex flex-wrap gap-2">
          {#each newDiagramDialects as dialectChoice (dialectChoice)}
            <label
              class="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input
                type="radio"
                name="dialect"
                value={dialectChoice}
                bind:group={dialect}
                class="accent-blueprint"
              />
              {messages.dialectNames[dialectChoice]}
            </label>
          {/each}
        </div>
      </fieldset>
      <fieldset class="grid gap-1.5">
        <legend class="mb-1.5 text-sm font-medium">{launchpadLabels.startLabel}</legend>
        <div class="flex flex-wrap gap-2">
          {#each diagramStarts as startChoice (startChoice)}
            <label
              class="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input
                type="radio"
                name="start"
                value={startChoice}
                bind:group={start}
                class="accent-blueprint"
              />
              {launchpadLabels.starts[startChoice]}
            </label>
          {/each}
        </div>
      </fieldset>
      {#if problem}
        <div
          class="rounded-md border border-destructive/40 px-3 py-2 text-sm"
          role="alert"
          data-testid="launchpad-problem"
        >
          <p class="font-medium text-destructive">{launchpadLabels.notCreated}</p>
          <p class="mt-0.5 text-muted-foreground">{problem}</p>
        </div>
      {/if}
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={!canCreate}>{labels.create}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
