<script lang="ts">
  // The diagram list on browser storage (PG-08, PG-09): the diagrams saved in this browser, the
  // most recently saved first, with rename and delete (PG-08.2), Open file and dropping a file
  // (PG-09.1), and New diagram with its dialect (DB-01.1). The first visit asks where new diagrams
  // are saved and Preferences changes it (PG-11.4); the list notes when the browser refused to keep
  // its storage (PG-08.8).
  import SettingsIcon from "@lucide/svelte/icons/settings";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import type { Dialect } from "@dbtablesketch/core-protocol";
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { hasFileNamed, type OpenedFile } from "#lib/storage/file-storage.ts";
  import { storageProblemOf, type DiagramSummary } from "#lib/storage/storage-adapter.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { createNewDiagram } from "./create-new-diagram.ts";
  import DeleteDiagramDialog from "./delete-diagram-dialog.svelte";
  import { provideDiagramListState } from "./diagram-list-state.svelte.ts";
  import FirstVisitDialog from "./first-visit-dialog.svelte";
  import { forgetLastDiagram, lastDiagramId } from "./last-diagram.ts";
  import NewDiagramDialog from "./new-diagram-dialog.svelte";
  import { openFileInEditor } from "./open-file-command.ts";
  import { useOpenedFileHandOff } from "./opened-files.ts";
  import { usePendingImportHandOff } from "./pending-imports.ts";
  import RenameDiagramDialog from "./rename-diagram-dialog.svelte";
  import ReplaceFileDialog from "./replace-file-dialog.svelte";
  import { describeStorageProblem, diagramFileName } from "./save-places.ts";
  import SavedDiagramCard from "./saved-diagram-card.svelte";
  import { currentTimeIso } from "./saved-time.ts";
  import { SavingPreferences, type NewDiagramPlace } from "./saving-preferences.svelte.ts";
  import { followStartPageArrival } from "./start-page-arrival.svelte.ts";
  import StartPageFrame from "./start-page-frame.svelte";
  import { shortSessionStarter, startShortSession } from "./start-short-session.ts";
  import { ViewPreferences } from "./view-preferences.svelte.ts";

  const storage = useAppStorage();
  const place = useDiagramPlace();
  const handOff = useOpenedFileHandOff();
  const diagramList = provideDiagramListState(storage.diagrams, storage.fileLinks);

  let now = $state(new Date());
  let diagramToRename = $state<DiagramSummary | null>(null);
  let diagramToDelete = $state<DiagramSummary | null>(null);
  let isNewDiagramOpen = $state(false);

  /** Where new diagrams are saved (PG-11.4, D6 of the saving plan), remembered in this browser. */
  const savingPreferences = new SavingPreferences();
  /** Optimized view (CV-25.1), the same switch the editor's Preferences shows. */
  const viewPreferences = new ViewPreferences();
  let isFirstVisitOpen = $state(savingPreferences.shouldAskOnFirstVisit);
  let isPreferencesOpen = $state(false);
  /**
   * The Preferences dialog loads when it is first opened, so the start page's first load stays
   * within its budget (PF-03.2).
   */
  let preferencesDialogLoading = $state<Promise<
    typeof import("#lib/features/diagrams/preferences-dialog.svelte")
  > | null>(null);

  function openPreferences() {
    preferencesDialogLoading ??= import("#lib/features/diagrams/preferences-dialog.svelte");
    isPreferencesOpen = true;
  }

  const arrival = followStartPageArrival({
    place,
    handOff,
    pendingImports: usePendingImportHandOff(),
    openNewDiagramDialog: () => (isNewDiagramOpen = true),
    startDiagram: startDiagramFromDriverLink,
    isReopenLastDiagramOn: () => savingPreferences.isReopenLastDiagramOn,
    listedDiagramIds: async () => {
      await diagramList.load();
      return diagramList.diagrams.map((diagram) => diagram.id);
    },
  });

  async function startDiagramFromDriverLink(dialect: Dialect) {
    // "This device" needs a folder window, which needs a click: a link saves it for later.
    const savePlace = newDiagramPlace() === "device" ? "later" : newDiagramPlace();
    await saveNewDiagram(
      { diagramName: messages.newDiagramDialog.defaultName, dialect, place: savePlace },
      { replaceState: true },
    );
  }

  /** A new diagram waiting for the Replace answer: its file name is already in the folder (D9). */
  let replaceQuestion = $state<{
    folderHandle: FileSystemDirectoryHandle;
    fileName: string;
    diagramName: string;
    dialect: Dialect;
  } | null>(null);

  onMount(() => {
    void diagramList.load();
    // Keeps "saved 5 minutes ago" current while the page stays open.
    const clock = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(clock);
  });

  /** The place new diagrams go; This device only where the browser has a folder window (D8). */
  function newDiagramPlace(): NewDiagramPlace {
    const savePlace = savingPreferences.newDiagramPlace ?? "later";
    return savePlace === "device" && !storage.files.canChooseFolders ? "browser" : savePlace;
  }

  async function createDiagram(diagramName: string, dialect: Dialect) {
    const savePlace = newDiagramPlace();
    if (savePlace !== "device") {
      await saveNewDiagram({ diagramName, dialect, place: savePlace });
      return;
    }
    // This device (D5, D9): the folder window opens first in the Create click, while the browser
    // still allows it.
    let folderHandle: FileSystemDirectoryHandle | null;
    try {
      folderHandle = await storage.files.chooseFolder();
    } catch (error) {
      toast.error(messages.newDiagramDialog.notCreated, {
        description: (error as Error).message,
      });
      return;
    }
    if (!folderHandle) {
      // Cancelled: the New diagram dialog stays open.
      return;
    }
    const fileName = diagramFileName(diagramName);
    if (await hasFileNamed(folderHandle, fileName).catch(() => false)) {
      replaceQuestion = { folderHandle, fileName, diagramName, dialect };
      return;
    }
    await saveNewDiagram({
      diagramName,
      dialect,
      place: savePlace,
      folder: { handle: folderHandle, fileName },
    });
  }

  async function replaceWithNewDiagram() {
    const question = replaceQuestion;
    replaceQuestion = null;
    if (!question) {
      return;
    }
    await saveNewDiagram({
      diagramName: question.diagramName,
      dialect: question.dialect,
      place: "device",
      folder: { handle: question.folderHandle, fileName: question.fileName },
    });
  }

  async function saveNewDiagram(
    choice: {
      diagramName: string;
      dialect: Dialect;
      place: NewDiagramPlace;
      folder?: { handle: FileSystemDirectoryHandle; fileName: string };
    },
    { replaceState: shouldReplaceEntry = false } = {},
  ) {
    try {
      const { diagramId, unsavedFile } = await createNewDiagram({
        ...choice,
        startSession: startShortSession,
        storage: storage.diagrams,
        fileLinks: storage.fileLinks,
        persistence: storage.persistence,
        now: currentTimeIso,
      });
      if (unsavedFile) {
        // Decide later (D5): the editor opens it unsaved, and the first Save opens Save as.
        handOff.put(diagramId, unsavedFile);
      }
      isNewDiagramOpen = false;
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      await goto(place.diagramPath(diagramId), { replaceState: shouldReplaceEntry });
    } catch (error) {
      toast.error(messages.newDiagramDialog.notCreated, {
        description: (error as Error).message,
      });
    }
  }

  /** Opens a chosen or dropped file; a file dropped with Shift held opens in a new tab (PG-09.10). */
  function openFile(file: OpenedFile | null, { isShiftHeld } = { isShiftHeld: false }) {
    void openFileInEditor(file, {
      handOff,
      startSession: shortSessionStarter(place),
      place,
      where: isShiftHeld ? "new_window" : "here",
    });
  }

  async function renameDiagram(diagram: DiagramSummary, diagramName: string) {
    try {
      await diagramList.rename(diagram.id, diagramName);
      diagramToRename = null;
      toast.success(messages.diagramRenamed(diagramName.trim()));
    } catch (error) {
      toast.error(messages.renameFailed, {
        description: messages.storageProblems[storageProblemOf(error)],
      });
    }
  }

  async function deleteDiagram(diagram: DiagramSummary) {
    try {
      await diagramList.remove(diagram.id);
      if (lastDiagramId(place) === diagram.id) {
        forgetLastDiagram(place);
      }
      diagramToDelete = null;
      toast.success(messages.diagramDeleted(diagram.name));
    } catch (error) {
      toast.error(messages.deleteFailed, {
        description: messages.storageProblems[storageProblemOf(error)],
      });
    }
  }
</script>

<StartPageFrame
  {arrival}
  placeLine={messages.diagramsStoredLocally}
  onNewDiagram={() => (isNewDiagramOpen = true)}
  onFileChosen={openFile}
  onFileDropped={openFile}
  isLinkProblemHeld={isFirstVisitOpen}
>
  {#snippet barButton()}
    <Button variant="ghost" size="sm" onclick={openPreferences}>
      <SettingsIcon aria-hidden="true" />{messages.preferences.open}
    </Button>
  {/snippet}
  {#snippet note()}
    {#if storage.persistence.isRefused}
      <p class="mt-2 text-sm text-muted-foreground" role="note" data-storage-note>
        {messages.storageNote}
      </p>
    {/if}
  {/snippet}
  {#if diagramList.status === "loading"}
    <p class="text-sm text-muted-foreground" role="status">{messages.loadingDiagrams}</p>
  {:else if diagramList.status === "failed"}
    <div
      class="flex gap-3 rounded-lg border border-destructive/40 bg-card p-4"
      role="alert"
      data-testid="storage-problem"
    >
      <TriangleAlertIcon aria-hidden="true" class="mt-0.5 size-4 shrink-0 text-destructive" />
      <div>
        <p class="font-medium">{messages.listProblemTitle}</p>
        <p class="mt-1 text-sm text-muted-foreground">
          {describeStorageProblem(diagramList.problem ?? "failed", false)}
        </p>
      </div>
    </div>
  {:else if diagramList.diagrams.length === 0}
    <div class="rounded-lg border border-dashed bg-card/60 p-6 text-center">
      <p class="font-medium">{messages.noDiagramsYet}</p>
      <p class="mt-1 text-sm text-muted-foreground">{messages.noDiagramsHint}</p>
    </div>
  {:else}
    <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={messages.yourDiagrams}>
      {#each diagramList.diagrams as diagram (diagram.id)}
        <li>
          <SavedDiagramCard
            {diagram}
            {now}
            linkedFile={diagramList.linkedFilePaths.get(diagram.id) ?? null}
            onRename={(chosen) => (diagramToRename = chosen)}
            onDelete={(chosen) => (diagramToDelete = chosen)}
          />
        </li>
      {/each}
    </ul>
  {/if}
</StartPageFrame>

<NewDiagramDialog
  isOpen={isNewDiagramOpen}
  onClose={() => (isNewDiagramOpen = false)}
  onCreate={createDiagram}
  newDiagramPlace={newDiagramPlace()}
/>
<RenameDiagramDialog
  diagram={diagramToRename}
  onClose={() => (diagramToRename = null)}
  onRename={renameDiagram}
/>
<ReplaceFileDialog
  isOpen={replaceQuestion !== null}
  fileName={replaceQuestion?.fileName ?? ""}
  folderName={replaceQuestion?.folderHandle.name ?? ""}
  onReplace={() => void replaceWithNewDiagram()}
  onCancel={() => (replaceQuestion = null)}
/>
<FirstVisitDialog
  isOpen={isFirstVisitOpen}
  canWriteFiles={storage.files.canChooseFolders}
  onAnswer={(answer) => {
    savingPreferences.answerFirstVisit(answer);
    isFirstVisitOpen = false;
  }}
/>
{#if preferencesDialogLoading}
  {#await preferencesDialogLoading then { default: PreferencesDialog }}
    <PreferencesDialog
      isOpen={isPreferencesOpen}
      onOpenChange={(isOpen) => (isPreferencesOpen = isOpen)}
      preferences={savingPreferences}
      canWriteFiles={storage.files.canChooseFolders}
      {viewPreferences}
    />
  {/await}
{/if}
<DeleteDiagramDialog
  diagram={diagramToDelete}
  onClose={() => (diagramToDelete = null)}
  onDelete={deleteDiagram}
/>
