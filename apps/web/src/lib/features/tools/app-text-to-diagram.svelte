<script lang="ts">
  // The app's SQL to diagram and DBML to diagram (IM-12.3). Static mode saves the new diagram in
  // browser storage, or where the person chose to keep new diagrams, asking for the folder of This
  // device in the click. Server mode opens a draft; a signed-out visitor gets a playground diagram,
  // saved as in static mode, while the playground is open (PG-06.2), and signs in first while it is
  // closed, when the text waits in this tab (kept-tool-text.ts). The SQL formatter hands its output
  // over in memory.
  import { onMount, untrack } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import ReplaceFileDialog from "#lib/features/diagrams/replace-file-dialog.svelte";
  import { diagramFileName } from "#lib/features/diagrams/save-places.ts";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import {
    SavingPreferences,
    type NewDiagramPlace,
  } from "#lib/features/diagrams/saving-preferences.svelte.ts";
  import {
    shortSessionStarter,
    startShortSession,
  } from "#lib/features/diagrams/start-short-session.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { PlaygroundClient } from "#lib/server-api/playground-client.ts";
  import { playgroundDatabaseName } from "#lib/storage/browser-database.ts";
  import { createPlaygroundPlace, type DiagramPlace } from "#lib/storage/diagram-place.ts";
  import { hasFileNamed } from "#lib/storage/file-storage.ts";
  import {
    createBrowserAppStorage,
    useAppStorage,
    useDiagramPlace,
    type AppStorage,
  } from "#lib/storage/storage-context.ts";

  import { createDiagramFromText, placeForToolDiagram } from "./create-diagram-from-text.ts";
  import { takeHandedOverText } from "./handed-over-text.ts";
  import { keepToolText, takeToolText } from "./kept-tool-text.ts";
  import TextToDiagramPage from "./text-to-diagram-page.svelte";
  import { formatOfPage, type TextToDiagramPageName, type ToolText } from "./tool-pages.ts";
  import { readToolVisitor, type ToolVisitor } from "./tool-visitor.ts";

  type Props = { pageName: TextToDiagramPageName };

  let { pageName }: Props = $props();

  type ChosenFolder = { handle: FileSystemDirectoryHandle; fileName: string };
  /** Where a new diagram is kept, with the addresses of its pages. */
  type DiagramHome = { storage: AppStorage; diagramPlace: DiagramPlace };

  const appHome: DiagramHome = { storage: useAppStorage(), diagramPlace: useDiagramPlace() };
  const isOnServer = appHome.diagramPlace.kind === "server";
  const handOff = useOpenedFileHandOff();
  const authClient = new AuthClient(messages.accountPages);
  const playgroundClient = new PlaygroundClient(messages.accountPages);
  const diagramName = messages.newDiagramDialog.defaultName;
  const keptText = untrack(() => (isOnServer ? takeToolText(pageName) : null));
  const handedOverText = untrack(() => takeHandedOverText(pageName));

  /** Null until the server answers, and in static mode. */
  let visitor = $state<ToolVisitor | null>(null);
  /** The folder already has a file of that name: Replace or Cancel decides (D9). */
  let replaceQuestion = $state.raw<{
    folder: ChosenFolder;
    answer: (isReplacing: boolean) => void;
  } | null>(null);

  onMount(async () => {
    if (isOnServer) {
      visitor = await readToolVisitor(authClient, playgroundClient);
    }
  });

  async function create(toolText: ToolText) {
    if (!isOnServer) {
      await createInBrowser(appHome, toolText);
      return;
    }
    // Asked again, since the visitor may have signed in or out in another tab.
    visitor = await readToolVisitor(authClient, playgroundClient);
    if (visitor === "signed_in") {
      await createIn(appHome, "server_draft", toolText);
    } else if (visitor === "playground") {
      const storage = createBrowserAppStorage(playgroundDatabaseName);
      const playgroundPlace = createPlaygroundPlace(() => playgroundClient.readTableCap());
      await createInBrowser({ storage, diagramPlace: playgroundPlace }, toolText);
    } else {
      await signInFirst(toolText);
    }
  }

  /** Saves the diagram where the person keeps new ones (PG-11.4), as the browser's list does. */
  async function createInBrowser(home: DiagramHome, toolText: ToolText) {
    const { files } = home.storage;
    const place = placeForToolDiagram(new SavingPreferences(), files.canChooseFolders);
    if (place !== "device") {
      await createIn(home, place, toolText);
      return;
    }
    // The folder window opens first, while the browser still counts the click.
    const folder = await chooseFolder(files);
    if (folder !== null) {
      await createIn(home, place, toolText, folder);
    }
  }

  async function signInFirst(toolText: ToolText) {
    if (!keepToolText(pageName, toolText)) {
      throw new Error(toolsMessages.tooLongToKeep);
    }
    const nextPage = encodeURIComponent(`/tools/${pageName}`);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the resolved sign-in page with its `next`
    await goto(`${resolve("/login")}?next=${nextPage}`);
  }

  /** The folder of This device; null when the window or the Replace question is cancelled. */
  async function chooseFolder(files: AppStorage["files"]): Promise<ChosenFolder | null> {
    const handle = await files.chooseFolder();
    if (handle === null) {
      return null;
    }
    const folder = { handle, fileName: diagramFileName(diagramName) };
    if (!(await hasFileNamed(handle, folder.fileName).catch(() => false))) {
      return folder;
    }
    const isReplacing = await new Promise<boolean>((resolveAnswer) => {
      replaceQuestion = { folder, answer: resolveAnswer };
    });
    replaceQuestion = null;
    return isReplacing ? folder : null;
  }

  async function createIn(
    { storage, diagramPlace }: DiagramHome,
    place: NewDiagramPlace | "server_draft",
    toolText: ToolText,
    folder?: ChosenFolder,
  ) {
    const { diagramId, file } = await createDiagramFromText(toolText, {
      diagramName,
      format: formatOfPage(pageName),
      startSession: shortSessionStarter(diagramPlace),
      storage,
      place,
      folder,
      now: currentTimeIso,
    });
    if (file !== null) {
      handOff.put(diagramId, file);
    }
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    await goto(diagramPlace.diagramPath(diagramId));
  }
</script>

<TextToDiagramPage
  {pageName}
  toolsHref={resolve("/tools")}
  startSession={startShortSession}
  onCreate={create}
  initialText={handedOverText ?? keptText}
  needsSigningIn={visitor === "needs_sign_in"}
/>
<ReplaceFileDialog
  isOpen={replaceQuestion !== null}
  fileName={replaceQuestion?.folder.fileName ?? ""}
  folderName={replaceQuestion?.folder.handle.name ?? ""}
  onReplace={() => replaceQuestion?.answer(true)}
  onCancel={() => replaceQuestion?.answer(false)}
/>
