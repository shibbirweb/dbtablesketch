<script lang="ts">
  // The diagram list in static mode (11-ui-architecture.md, Routes; PG-08, PG-09): the diagrams
  // saved in this browser, the most recently saved first, with rename and delete (PG-08.2), Open
  // file and dropping a file (PG-09.1), New diagram with its dialect (DB-01.1), and in a build with
  // the design preview (vite.config.ts) its note and the sample diagram. The first visit asks where
  // new diagrams are saved and Preferences changes it (PG-11.4); the list notes when the browser
  // refused to keep its storage (PG-08.8). In server mode the list is the signed-in user's
  // dashboard (DM-01, `features/dashboard/`). A link that holds a schema opens here as a new diagram
  // (PG-04, `features/diagram-links/`).
  import FileUpIcon from "@lucide/svelte/icons/file-up";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import SettingsIcon from "@lucide/svelte/icons/settings";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import UserCogIcon from "@lucide/svelte/icons/user-cog";
  import type { Dialect } from "@dbtablesketch/core-protocol";
  import { onDestroy, onMount } from "svelte";

  import { afterNavigate, goto, replaceState } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appChannel, appVersion, isServerMode, sourceCodeUrl } from "#lib/app-info.ts";
  import AppLogo from "#lib/components/app-logo.svelte";
  import { startCoreWorker } from "#lib/core";
  import {
    createNewDiagram,
    createServerDiagram,
    createServerDiagramFromFile,
  } from "#lib/features/diagrams/create-new-diagram.ts";
  import DashboardPage from "#lib/features/dashboard/dashboard-page.svelte";
  import {
    provideDashboardState,
    viewFromUrl,
  } from "#lib/features/dashboard/dashboard-state.svelte.ts";
  import {
    loadDiagramLinkOpening,
    loadLinkProblemDialog,
  } from "#lib/features/diagram-links/load-diagram-links.ts";
  import type { DiagramLinkProblem } from "#lib/features/diagram-links/open-diagram-link.ts";
  import DeleteDiagramDialog from "#lib/features/diagrams/delete-diagram-dialog.svelte";
  import { provideDiagramListState } from "#lib/features/diagrams/diagram-list-state.svelte.ts";
  import {
    dialectOfDriverLink,
    driverSearchParameter,
    type DriverLink,
  } from "#lib/features/diagrams/driver-link.ts";
  import FileDropTarget from "#lib/features/diagrams/file-drop-target.svelte";
  import FirstVisitDialog from "#lib/features/diagrams/first-visit-dialog.svelte";
  import LaunchpadDialog, {
    type DiagramStart,
    type LaunchpadChoice,
  } from "#lib/features/diagrams/launchpad-dialog.svelte";
  import {
    diagramToReopen,
    forgetLastDiagram,
    lastDiagramId,
  } from "#lib/features/diagrams/last-diagram.ts";
  import {
    asksForNewDiagram,
    newDiagramSearchParameter,
  } from "#lib/features/diagrams/new-diagram-link.ts";
  import NewDiagramDialog from "#lib/features/diagrams/new-diagram-dialog.svelte";
  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { usePendingImportHandOff } from "#lib/features/diagrams/pending-imports.ts";
  import RenameDiagramDialog from "#lib/features/diagrams/rename-diagram-dialog.svelte";
  import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
  import ReplaceFileDialog from "#lib/features/diagrams/replace-file-dialog.svelte";
  import SampleDiagramCard from "#lib/features/diagrams/sample-diagram-card.svelte";
  import { sampleDiagrams } from "#lib/features/diagrams/sample-diagrams.ts";
  import SavedDiagramCard from "#lib/features/diagrams/saved-diagram-card.svelte";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import { diagramFileName } from "#lib/features/diagrams/save-places.ts";
  import {
    SavingPreferences,
    type NewDiagramPlace,
  } from "#lib/features/diagrams/saving-preferences.svelte.ts";
  import { ViewPreferences } from "#lib/features/diagrams/view-preferences.svelte.ts";
  import SourceCodeFooter from "#lib/features/source-code/source-code-footer.svelte";
  import { sourceLink } from "#lib/features/source-code/source-link.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import { hasFileNamed, type OpenedFile } from "#lib/storage/file-storage.ts";
  import { isImportedFileName } from "#lib/storage/imported-files.ts";
  import { ServerStorage } from "#lib/storage/server-storage.ts";
  import { storageProblemOf, type DiagramSummary } from "#lib/storage/storage-adapter.ts";
  import { useAppStorage } from "#lib/storage/storage-context.ts";

  const storage = useAppStorage();
  const handOff = useOpenedFileHandOff();
  const pendingImports = usePendingImportHandOff();
  const diagramList = provideDiagramListState(storage.diagrams, storage.fileLinks);
  // Server mode's storage is always ServerStorage (createServerAppStorage).
  const serverStorage =
    isServerMode && storage.diagrams instanceof ServerStorage ? storage.diagrams : null;
  const dashboard = serverStorage ? provideDashboardState(serverStorage) : null;

  let now = $state(new Date());
  let diagramToRename = $state<DiagramSummary | null>(null);
  let diagramToDelete = $state<DiagramSummary | null>(null);
  let isNewDiagramOpen = $state(false);
  /** The launchpad's start and file when a file was dropped on the page (DM-07.5). */
  let launchpadStart = $state<{ start: DiagramStart; file: OpenedFile | null }>({
    start: "empty",
    file: null,
  });

  /** Where new diagrams are saved (PG-11.4, D6 of the saving plan), remembered in this browser. */
  const savingPreferences = new SavingPreferences();
  /** Optimized view (CV-25.1), the same switch the editor's Preferences shows. */
  const viewPreferences = new ViewPreferences();
  // Server mode never asks where new diagrams are saved: the server is the only place (D2 of the
  // server-saving plan).
  let isFirstVisitOpen = $state(!isServerMode && savingPreferences.shouldAskOnFirstVisit);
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

  // PG-08.9: entering the app at the list reopens the diagram open last; the logo and File > Close
  // reach the list by client navigation, which is never "enter".
  afterNavigate((navigation) => {
    // DM-10.3: All diagrams or Favorites comes from the URL, so a reload, Back and Forward keep it.
    if (dashboard) {
      dashboard.chooseView(viewFromUrl(page.url));
    }
    // PG-04: a link that holds a schema wins over everything else, also when signing in led here.
    if (hasLinkInHash()) {
      void openLinkInHash();
      return;
    }
    const isEntering = navigation.type === "enter";
    if (isEntering) {
      // DB-05.1: a driver link starts a new diagram and wins over reopening the last one.
      const driverLink = dialectOfDriverLink(page.url);
      if (driverLink) {
        void startDiagramFromDriverLink(driverLink);
        return;
      }
    }
    // NV-05.1: File > New reaches the list by client navigation with `?new`; an address typed
    // with it enters the app the same way. Either opens the New diagram dialog, not the last one.
    if (asksForNewDiagram(page.url)) {
      openNewDiagramFromLink();
      return;
    }
    if (isEntering && savingPreferences.isReopenLastDiagramOn) {
      void reopenLastDiagram();
    }
  });

  /** What the page says while a link is being opened; null when none is. */
  let linkOpeningStatus = $state<string | null>(null);
  let linkProblem = $state.raw<DiagramLinkProblem | null>(null);
  /** The dialog is loaded with the first problem, and then stays on the page. */
  let isLinkProblemDialogNeeded = $state(false);
  /** Stops the link being opened, when another one comes or the page is left. */
  let linkOpening: AbortController | null = null;
  onDestroy(() => linkOpening?.abort());

  function hasLinkInHash(): boolean {
    return window.location.hash.length > 1;
  }

  /** Opens the link in the address's hash as a new, unsaved diagram, or says why not (PG-04). */
  async function openLinkInHash() {
    const linkAddress = new URL(window.location.href);
    // The hash goes first, so a reload or Back never makes a second diagram (PG-04.5).
    const address = new URL(linkAddress.href.replace(/#.*$/, ""));
    address.searchParams.delete(driverSearchParameter);
    address.searchParams.delete(newDiagramSearchParameter);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    replaceState(address, page.state);
    linkOpening?.abort();
    const opening = new AbortController();
    linkOpening = opening;
    linkProblem = null;
    try {
      const { diagramLinkMessages, openDiagramLink } = await loadDiagramLinkOpening();
      if (opening.signal.aborted) {
        return;
      }
      linkOpeningStatus = diagramLinkMessages.opening;
      const result = await openDiagramLink(linkAddress, { startSession, signal: opening.signal });
      if (opening.signal.aborted) {
        return;
      }
      if (!result.ok) {
        linkProblem = result.problem;
        isLinkProblemDialogNeeded = true;
        return;
      }
      const { diagramId, file, pendingImport, notice } = result.opened;
      if (notice !== null) {
        toast.info(notice);
      }
      handOff.put(diagramId, file);
      if (pendingImport) {
        pendingImports.put(diagramId, pendingImport);
      }
      await goto(resolve("/d/[id]", { id: diagramId }), { replaceState: true });
    } catch (error) {
      toast.error(messages.newDiagramDialog.notCreated, {
        description: (error as Error).message,
      });
    } finally {
      if (linkOpening === opening) {
        linkOpeningStatus = null;
      }
    }
  }

  function openNewDiagramFromLink() {
    // The parameter goes first, so a reload or Back does not open the dialog again.
    const address = new URL(page.url.href);
    address.searchParams.delete(newDiagramSearchParameter);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    replaceState(address, page.state);
    openLaunchpad();
  }

  async function startDiagramFromDriverLink(driverLink: DriverLink) {
    // The parameter goes first, so a reload or Back never makes a second diagram.
    const address = new URL(page.url.href);
    address.searchParams.delete(driverSearchParameter);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    replaceState(address, page.state);
    if (!driverLink.isKnown) {
      toast.info(messages.driverLink.unknownDriver(driverLink.driver));
    }
    if (isServerMode) {
      await startServerDiagramFromDriverLink(driverLink.dialect);
      return;
    }
    // "This device" needs a folder window, which needs a click: a link saves it for later.
    const place = newDiagramPlace() === "device" ? "later" : newDiagramPlace();
    await saveNewDiagram(
      { diagramName: messages.newDiagramDialog.defaultName, dialect: driverLink.dialect, place },
      { replaceState: true },
    );
  }

  /** Server mode: a driver link creates the diagram on the server with the default name. */
  async function startServerDiagramFromDriverLink(dialect: Dialect) {
    try {
      const diagramId = await createServerDiagram({
        diagramName: messages.newDiagramDialog.defaultName,
        dialect,
        startSession,
        storage: storage.diagrams,
        now: currentTimeIso,
      });
      await goto(resolve("/d/[id]", { id: diagramId }), { replaceState: true });
    } catch (error) {
      toast.error(messages.newDiagramDialog.notCreated, {
        description: (error as Error).message,
      });
    }
  }

  /** The ids of the diagrams on the list; on the server the dashboard's one request (DM-01.1). */
  async function listedDiagramIds(): Promise<string[]> {
    if (dashboard) {
      await dashboard.loadOnce();
      return dashboard.diagrams.map((diagram) => diagram.id);
    }
    await diagramList.load();
    return diagramList.diagrams.map((diagram) => diagram.id);
  }

  async function reopenLastDiagram() {
    const diagramId = diagramToReopen(await listedDiagramIds());
    if (diagramId) {
      await goto(resolve("/d/[id]", { id: diagramId }), { replaceState: true });
    }
  }
  /** A new diagram waiting for the Replace answer: its file name is already in the folder (D9). */
  let replaceQuestion = $state<{
    folderHandle: FileSystemDirectoryHandle;
    fileName: string;
    diagramName: string;
    dialect: Dialect;
  } | null>(null);

  /** Starts a short-lived core session, for a new diagram or an imported file. */
  async function startSession(): Promise<CoreSession> {
    const session = new CoreSession(startCoreWorker());
    await session.start(appVersion);
    return session;
  }

  onMount(() => {
    // The server dashboard reads its own list (dashboard-page.svelte).
    if (!dashboard) {
      void diagramList.load();
    }
    // Keeps "saved 5 minutes ago" current while the page stays open.
    const clock = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(clock);
  });

  /** The place new diagrams go; This device only where the browser has a folder window (D8). */
  function newDiagramPlace(): NewDiagramPlace {
    const place = savingPreferences.newDiagramPlace ?? "later";
    return place === "device" && !storage.files.canChooseFolders ? "browser" : place;
  }

  async function createDiagram(diagramName: string, dialect: Dialect) {
    const place = newDiagramPlace();
    if (place !== "device") {
      await saveNewDiagram({ diagramName, dialect, place });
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
      place,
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
        startSession,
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
      await goto(resolve("/d/[id]", { id: diagramId }), { replaceState: shouldReplaceEntry });
    } catch (error) {
      toast.error(messages.newDiagramDialog.notCreated, {
        description: (error as Error).message,
      });
    }
  }

  /**
   * Server mode's Create (DM-07.2 to DM-07.4, DM-07.6): Empty and Import SQL create the empty
   * diagram on the server, Import SQL leaving the Import dialog (with a dropped file) for the
   * editor; Open a file creates the file's document as it is. Then the editor opens. A failure
   * answers its reason, which the launchpad shows with the values kept.
   */
  async function createOnServer(choice: LaunchpadChoice): Promise<string | null> {
    let diagramId: string;
    try {
      // Server mode's storage is always ServerStorage (createServerAppStorage).
      diagramId =
        choice.start === "open_file" && choice.file && storage.diagrams instanceof ServerStorage
          ? await createServerDiagramFromFile({ file: choice.file, storage: storage.diagrams })
          : await createServerDiagram({
              diagramName: choice.diagramName,
              dialect: choice.dialect,
              startSession,
              storage: storage.diagrams,
              now: currentTimeIso,
            });
    } catch (error) {
      return (error as Error).message;
    }
    if (choice.start === "import_sql") {
      pendingImports.put(diagramId, { file: choice.file });
    }
    isNewDiagramOpen = false;
    await goto(resolve("/d/[id]", { id: diagramId }));
    return null;
  }

  /** Opens the launchpad with Empty, as the New diagram button and `?new` do. */
  function openLaunchpad() {
    launchpadStart = { start: "empty", file: null };
    isNewDiagramOpen = true;
  }

  /** The first-use state's Import (DM-01.4): the launchpad with Import SQL chosen. */
  function openLaunchpadForImport() {
    launchpadStart = { start: "import_sql", file: null };
    isNewDiagramOpen = true;
  }

  /**
   * Server mode's drop (DM-07.5): an SQL, DBML or schema.rb file opens the launchpad with
   * Import and the file, which then waits in the editor's Import dialog; any other file with Open a file and the file,
   * which the launchpad checks.
   */
  function openLaunchpadWithFile(file: OpenedFile | null) {
    if (!file) {
      return;
    }
    launchpadStart = { start: isImportedFileName(file.name) ? "import_sql" : "open_file", file };
    isNewDiagramOpen = true;
  }

  /** Opens a chosen or dropped file; a file dropped with Shift held opens in a new tab (PG-09.10). */
  function openFile(file: OpenedFile | null, { isShiftHeld } = { isShiftHeld: false }) {
    void openFileInEditor(file, {
      handOff,
      startSession,
      where: isShiftHeld ? "new_window" : "here",
    });
  }

  async function chooseFileToOpen() {
    try {
      openFile(await storage.files.chooseFile());
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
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
      if (lastDiagramId() === diagram.id) {
        forgetLastDiagram();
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

<!-- A link typed or pasted while the page is open changes only the hash. -->
<svelte:window
  onhashchange={() => {
    if (hasLinkInHash()) {
      void openLinkInHash();
    }
  }}
/>

<svelte:head>
  <title>{messages.yourDiagrams} | {messages.appName}</title>
</svelte:head>

<div class="flex min-h-dvh flex-col">
  <header class="flex h-14 items-center gap-3 border-b bg-card px-4 sm:px-6">
    <AppLogo />
    <span class="font-semibold tracking-tight">{messages.appName}</span>
    <span
      class="hidden rounded-full border px-2 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline"
      data-testid="app-version"
    >
      {messages.versionLabel(appVersion, appChannel)}
    </span>
    <div class="ml-auto flex items-center gap-2">
      <a
        class="hidden text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:inline"
        href={isServerMode ? sourceLink.url : sourceCodeUrl}
        rel="external noopener">{messages.sourceCode}</a
      >
      {#if !isServerMode}
        <!-- The server build's Preferences holds only View, opened from the editor's File menu (D2). -->
        <Button variant="ghost" size="sm" onclick={openPreferences}>
          <SettingsIcon aria-hidden="true" />{messages.preferences.open}
        </Button>
      {/if}
      {#if isServerMode}
        <!-- The server build's account and instance settings (SV-05.1). -->
        <Button variant="ghost" size="sm" href={resolve("/settings")}>
          <UserCogIcon aria-hidden="true" />{messages.settingsPages.open}
        </Button>
      {/if}
      <ThemeToggle label={messages.toggleTheme} />
    </div>
  </header>

  <main class="relative flex-1">
    <div
      aria-hidden="true"
      class="blueprint-grid pointer-events-none absolute inset-x-0 top-0 h-72 [mask-image:linear-gradient(to_bottom,black,transparent)]"
    ></div>

    <div class="relative mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      {#if linkOpeningStatus !== null}
        <p class="mb-6 text-sm text-muted-foreground" role="status" data-link-opening>
          {linkOpeningStatus}
        </p>
      {/if}
      {#if sampleDiagrams.length > 0}
        <p
          class="mb-6 inline-flex items-center gap-2 rounded-md border border-dashed border-blueprint/50 bg-card px-2.5 py-1 font-mono text-xs text-blueprint"
          data-testid="editor-coming-soon"
        >
          {messages.designPreviewNote}
        </p>
      {/if}

      <div class="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="text-3xl font-semibold tracking-tight">{messages.yourDiagrams}</h1>
          <p class="mt-2 text-muted-foreground">
            {isServerMode ? messages.diagramsStoredOnServer : messages.diagramsStoredLocally}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button onclick={openLaunchpad}>
            <PlusIcon aria-hidden="true" />{messages.newDiagram}
          </Button>
          <Button variant="outline" onclick={chooseFileToOpen}>
            <FileUpIcon aria-hidden="true" />{messages.openFile}
          </Button>
          <Button variant="ghost" href={resolve("/tools")}>{messages.tools}</Button>
        </div>
      </div>
      <p class="mt-3 font-mono text-xs text-muted-foreground sm:text-right">
        {messages.dropFileHint}
      </p>
      {#if !isServerMode && storage.persistence.isRefused}
        <p class="mt-2 text-sm text-muted-foreground" role="note" data-storage-note>
          {messages.storageNote}
        </p>
      {/if}

      <section class="mt-8" aria-labelledby="saved-diagrams-heading">
        <h2 id="saved-diagrams-heading" class="sr-only">{messages.yourDiagrams}</h2>
        {#if dashboard && serverStorage}
          <DashboardPage
            storage={serverStorage}
            {startSession}
            onNewDiagram={openLaunchpad}
            onImport={openLaunchpadForImport}
          />
        {:else if diagramList.status === "loading"}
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
      </section>

      {#if sampleDiagrams.length > 0}
        <section class="mt-12" aria-labelledby="design-previews-heading">
          <h2 id="design-previews-heading" class="text-lg font-semibold tracking-tight">
            {messages.designPreviews}
          </h2>
          <p class="mt-1 text-sm text-muted-foreground">{messages.designPreviewsHint}</p>
          <ul
            class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            aria-label={messages.designPreviews}
          >
            {#each sampleDiagrams as diagram (diagram.id)}
              <li><SampleDiagramCard {diagram} /></li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>
  </main>

  {#if isServerMode}
    <!-- Server mode links the running server's source here too (SV-09.2). -->
    <SourceCodeFooter class="justify-between border-t px-4 py-3 sm:px-6">
      <span>{messages.tagline}</span>
    </SourceCodeFooter>
  {:else}
    <footer class="border-t px-4 py-3 text-sm text-muted-foreground sm:px-6">
      {messages.tagline}
    </footer>
  {/if}
</div>

<FileDropTarget onFile={isServerMode ? openLaunchpadWithFile : openFile} />

{#if isServerMode}
  <!-- The launchpad (DM-07): the server is the only place, so it asks how to start instead. -->
  <LaunchpadDialog
    isOpen={isNewDiagramOpen}
    onClose={() => (isNewDiagramOpen = false)}
    onCreate={createOnServer}
    initialStart={launchpadStart.start}
    initialFile={launchpadStart.file}
  />
{:else}
  <NewDiagramDialog
    isOpen={isNewDiagramOpen}
    onClose={() => (isNewDiagramOpen = false)}
    onCreate={createDiagram}
    newDiagramPlace={newDiagramPlace()}
  />
{/if}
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
{#if !isServerMode}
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
{/if}
{#if isLinkProblemDialogNeeded}
  {#await loadLinkProblemDialog() then { default: LinkProblemDialog }}
    <LinkProblemDialog
      problem={isFirstVisitOpen ? null : linkProblem}
      onClose={() => (linkProblem = null)}
    />
  {/await}
{/if}
<DeleteDiagramDialog
  diagram={diagramToDelete}
  onClose={() => (diagramToDelete = null)}
  onDelete={deleteDiagram}
/>
