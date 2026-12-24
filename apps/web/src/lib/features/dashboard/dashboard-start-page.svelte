<script lang="ts">
  // The start page on a server (DM-01): the signed-in user's dashboard, with the launchpad for a
  // new diagram (DM-07) and for a file dropped on the page (DM-07.5). It never asks where new
  // diagrams are saved: the server is the only place (D2 of the server-saving plan). All diagrams
  // or Favorites comes from the URL (DM-10.3).
  import UserCogIcon from "@lucide/svelte/icons/user-cog";
  import type { Dialect } from "@dbtablesketch/core-protocol";

  import { afterNavigate, goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import {
    createServerDiagram,
    createServerDiagramFromFile,
  } from "#lib/features/diagrams/create-new-diagram.ts";
  import LaunchpadDialog, {
    type DiagramStart,
    type LaunchpadChoice,
  } from "#lib/features/diagrams/launchpad-dialog.svelte";
  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { usePendingImportHandOff } from "#lib/features/diagrams/pending-imports.ts";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import { SavingPreferences } from "#lib/features/diagrams/saving-preferences.svelte.ts";
  import { followStartPageArrival } from "#lib/features/diagrams/start-page-arrival.svelte.ts";
  import StartPageFrame from "#lib/features/diagrams/start-page-frame.svelte";
  import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { OpenedFile } from "#lib/storage/file-storage.ts";
  import { isImportedFileName } from "#lib/storage/imported-files.ts";
  import type { ServerStorage } from "#lib/storage/server-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import DashboardPage from "./dashboard-page.svelte";
  import { provideDashboardState, viewFromUrl } from "./dashboard-state.svelte.ts";

  let { serverStorage }: { serverStorage: ServerStorage } = $props();

  const place = useDiagramPlace();
  const handOff = useOpenedFileHandOff();
  const pendingImports = usePendingImportHandOff();
  // svelte-ignore state_referenced_locally
  const dashboard = provideDashboardState(serverStorage);
  const savingPreferences = new SavingPreferences();

  let isNewDiagramOpen = $state(false);
  /** The launchpad's start and file when a file was dropped on the page (DM-07.5). */
  let launchpadStart = $state<{ start: DiagramStart; file: OpenedFile | null }>({
    start: "empty",
    file: null,
  });

  // DM-10.3: the view comes from the URL, so a reload, Back and Forward keep it. Registered before
  // the arrival's own, so the view is chosen first.
  afterNavigate(() => dashboard.chooseView(viewFromUrl(page.url)));

  const arrival = followStartPageArrival({
    place,
    handOff,
    pendingImports,
    openNewDiagramDialog: openLaunchpad,
    startDiagram: startDiagramFromDriverLink,
    isReopenLastDiagramOn: () => savingPreferences.isReopenLastDiagramOn,
    // The dashboard's one request (DM-01.1).
    listedDiagramIds: async () => {
      await dashboard.loadOnce();
      return dashboard.diagrams.map((diagram) => diagram.id);
    },
  });

  /** A driver link creates the diagram on the server with the default name. */
  async function startDiagramFromDriverLink(dialect: Dialect) {
    try {
      const diagramId = await createServerDiagram({
        diagramName: messages.newDiagramDialog.defaultName,
        dialect,
        startSession: startShortSession,
        storage: serverStorage,
        now: currentTimeIso,
      });
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      await goto(place.diagramPath(diagramId), { replaceState: true });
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
      diagramId =
        choice.start === "open_file" && choice.file
          ? await createServerDiagramFromFile({ file: choice.file, storage: serverStorage })
          : await createServerDiagram({
              diagramName: choice.diagramName,
              dialect: choice.dialect,
              startSession: startShortSession,
              storage: serverStorage,
              now: currentTimeIso,
            });
    } catch (error) {
      return (error as Error).message;
    }
    if (choice.start === "import_sql") {
      pendingImports.put(diagramId, { file: choice.file });
    }
    isNewDiagramOpen = false;
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    await goto(place.diagramPath(diagramId));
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

  /** Open file's choice opens in the editor (PG-09.1). */
  function openFile(file: OpenedFile | null) {
    void openFileInEditor(file, { handOff, startSession: startShortSession, place });
  }
</script>

<StartPageFrame
  {arrival}
  placeLine={messages.diagramsStoredOnServer}
  onNewDiagram={openLaunchpad}
  onFileChosen={openFile}
  onFileDropped={openLaunchpadWithFile}
>
  {#snippet barButton()}
    <!-- The account and instance settings (SV-05.1). Preferences, which holds only View here, opens
         from the editor's File menu (D2). -->
    <Button variant="ghost" size="sm" href={resolve("/settings")}>
      <UserCogIcon aria-hidden="true" />{messages.settingsPages.open}
    </Button>
  {/snippet}
  <DashboardPage
    storage={serverStorage}
    startSession={startShortSession}
    onNewDiagram={openLaunchpad}
    onImport={openLaunchpadForImport}
  />
</StartPageFrame>

<!-- The launchpad (DM-07): the server is the only place, so it asks how to start instead. -->
<LaunchpadDialog
  isOpen={isNewDiagramOpen}
  onClose={() => (isNewDiagramOpen = false)}
  onCreate={createOnServer}
  initialStart={launchpadStart.start}
  initialFile={launchpadStart.file}
/>
