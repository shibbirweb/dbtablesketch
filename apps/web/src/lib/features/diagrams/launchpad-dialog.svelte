<script lang="ts" module>
  import type { Dialect } from "@dbtablesketch/core-protocol";

  import type { OpenedFile } from "#lib/storage/file-storage.ts";

  /** How a new diagram starts on the server (DM-07.1); Empty is the default. */
  export type DiagramStart = "empty" | "import_sql" | "open_file";

  export type LaunchpadChoice = {
    diagramName: string;
    dialect: Dialect;
    start: DiagramStart;
    /** Open a file's `.dbts.json` file, or the file dropped for Import; null otherwise. */
    file: OpenedFile | null;
  };
</script>

<script lang="ts">
  // Server mode's New diagram, the launchpad (DM-07.1): a name, a dialect (MySQL by default) and
  // how to start, Empty, Import or Open a file. Create waits for the page's answer: null once
  // the diagram is created (the page opens the editor), or the reason it was not, shown here with
  // the values kept as typed (DM-07.6). Open a file takes a `.dbts.json` file whose name and
  // database show read-only, since the document is created as it is (DM-07.4, D7 of the
  // server-saving plan). A file dropped on the start page opens it with its start chosen (DM-07.5).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { describeDiagramFile } from "#lib/storage/diagram-summary.ts";
  import { isOpenableFileName, openedFileFromFile } from "#lib/storage/file-storage.ts";
  import { isImportedFileName } from "#lib/storage/imported-files.ts";

  import { newDiagramDialects } from "./create-new-diagram.ts";

  type Props = {
    isOpen: boolean;
    onClose: () => void;
    /** Resolves null when the diagram was created, or the reason it was not. */
    onCreate: (choice: LaunchpadChoice) => Promise<string | null>;
    /** The start chosen when the dialog opens; Empty when left out. */
    initialStart?: DiagramStart;
    /** A dropped file for `initialStart`: a `.dbts.json` to open, or one Import reads. */
    initialFile?: OpenedFile | null;
  };

  /** What a chosen `.dbts.json` file holds, or why it cannot be created. */
  type FileDetails =
    { ok: true; diagramName: string; dialect: Dialect } | { ok: false; message: string };

  let { isOpen, onClose, onCreate, initialStart = "empty", initialFile = null }: Props = $props();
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
    return initialStart;
  });
  /** Open a file's file: the dropped one, or the one chosen here. */
  let diagramFile = $derived.by<OpenedFile | null>(() => {
    void isOpen;
    return initialStart === "open_file" ? initialFile : null;
  });
  /** Import's dropped file, which waits in the editor's Import dialog. */
  const importedFile = $derived(isOpen && initialStart === "import_sql" ? initialFile : null);
  const fileDetails = $derived(diagramFile ? detailsOf(diagramFile) : null);
  const isFromFile = $derived(start === "open_file");
  const fileProblem = $derived(
    isFromFile && fileDetails?.ok === false ? fileDetails.message : null,
  );
  let problem = $derived.by<string | null>(() => {
    void isOpen;
    return null;
  });
  let isCreating = $state(false);
  let fileInput = $state<HTMLInputElement | null>(null);
  const canCreate = $derived(
    !isCreating && (isFromFile ? fileDetails?.ok === true : diagramName.trim() !== ""),
  );

  function detailsOf(file: OpenedFile): FileDetails {
    if (isImportedFileName(file.name)) {
      return { ok: false, message: launchpadLabels.fileIsImport(file.name) };
    }
    try {
      const described = describeDiagramFile(file.bytes);
      return { ok: true, diagramName: described.name, dialect: described.dialect };
    } catch (error) {
      if (!isOpenableFileName(file.name)) {
        return { ok: false, message: messages.fileOpening.notOpenable(file.name) };
      }
      return { ok: false, message: (error as Error).message };
    }
  }

  async function chooseFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    // Cleared, so choosing the same file again reads it again.
    input.value = "";
    if (file) {
      problem = null;
      diagramFile = await openedFileFromFile(file, null);
    }
  }

  function choiceToCreate(): LaunchpadChoice {
    if (isFromFile && fileDetails?.ok) {
      return {
        diagramName: fileDetails.diagramName,
        dialect: fileDetails.dialect,
        start,
        file: diagramFile,
      };
    }
    return { diagramName, dialect, start, file: start === "import_sql" ? importedFile : null };
  }

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!canCreate) {
      return;
    }
    isCreating = true;
    problem = null;
    try {
      problem = await onCreate(choiceToCreate());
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
      {#if isFromFile && fileDetails?.ok}
        <!-- The file's own name and database: the document is created as it is (D7). -->
        <label class="grid gap-1.5">
          <span class="text-sm font-medium">{labels.nameLabel}</span>
          <input
            type="text"
            value={fileDetails.diagramName}
            readonly
            class="h-9 w-full rounded-md border bg-muted px-3 text-sm text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          />
        </label>
        <label class="grid gap-1.5">
          <span class="text-sm font-medium">{labels.dialectLabel}</span>
          <input
            type="text"
            value={messages.dialectNames[fileDetails.dialect]}
            readonly
            class="h-9 w-full rounded-md border bg-muted px-3 text-sm text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          />
        </label>
        <p class="text-sm text-muted-foreground">{launchpadLabels.fileDetails}</p>
      {:else}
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
            disabled={isFromFile}
            class="h-9 w-full rounded-md border bg-background px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-50"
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
                  disabled={isFromFile}
                  class="accent-blueprint"
                />
                {messages.dialectNames[dialectChoice]}
              </label>
            {/each}
          </div>
        </fieldset>
      {/if}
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
      {#if isFromFile}
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <Button variant="outline" size="sm" onclick={() => fileInput?.click()}>
            {launchpadLabels.chooseFile}
          </Button>
          <input
            bind:this={fileInput}
            type="file"
            class="hidden"
            accept=".dbts.json,.json"
            tabindex="-1"
            aria-hidden="true"
            data-launchpad-file-input
            onchange={chooseFile}
          />
          <span class="truncate text-muted-foreground" data-launchpad-file-name>
            {diagramFile?.name ?? launchpadLabels.noFileChosen}
          </span>
        </div>
      {:else if start === "import_sql" && importedFile}
        <p class="text-sm text-muted-foreground" data-launchpad-imported-file>
          {launchpadLabels.importedFileWaits(importedFile.name)}
        </p>
      {/if}
      {#if fileProblem}
        <div
          class="rounded-md border border-destructive/40 px-3 py-2 text-sm"
          role="alert"
          data-testid="launchpad-problem"
        >
          <p class="font-medium text-destructive">{messages.fileOpening.couldNotOpen}</p>
          <p class="mt-0.5 text-muted-foreground">{fileProblem}</p>
        </div>
      {:else if problem}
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
