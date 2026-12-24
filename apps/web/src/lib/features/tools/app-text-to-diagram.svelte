<script lang="ts">
  // The app's SQL to diagram and DBML to diagram (IM-12.3). Static mode saves the new diagram in
  // browser storage, or where the person chose to keep new diagrams, asking for the folder of This
  // device in the click. Server mode opens a draft; a signed-out visitor signs in first, and the
  // text waits in this tab (kept-tool-text.ts). The SQL formatter hands its output over in memory.
  import { onMount, untrack } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { appVersion, isServerMode } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import ReplaceFileDialog from "#lib/features/diagrams/replace-file-dialog.svelte";
  import { diagramFileName } from "#lib/features/diagrams/save-places.ts";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import {
    SavingPreferences,
    type NewDiagramPlace,
  } from "#lib/features/diagrams/saving-preferences.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import { hasFileNamed } from "#lib/storage/file-storage.ts";
  import { useAppStorage } from "#lib/storage/storage-context.ts";

  import { createDiagramFromText, placeForToolDiagram } from "./create-diagram-from-text.ts";
  import { takeHandedOverText } from "./handed-over-text.ts";
  import { keepToolText, takeToolText } from "./kept-tool-text.ts";
  import TextToDiagramPage from "./text-to-diagram-page.svelte";
  import { formatOfPage, type TextToDiagramPageName, type ToolText } from "./tool-pages.ts";

  type Props = { pageName: TextToDiagramPageName };

  let { pageName }: Props = $props();

  type ChosenFolder = { handle: FileSystemDirectoryHandle; fileName: string };

  const storage = useAppStorage();
  const handOff = useOpenedFileHandOff();
  const authClient = new AuthClient(messages.accountPages);
  const diagramName = messages.newDiagramDialog.defaultName;
  const keptText = untrack(() => (isServerMode ? takeToolText(pageName) : null));
  const handedOverText = untrack(() => takeHandedOverText(pageName));

  let isSignedOut = $state(false);
  /** The folder already has a file of that name: Replace or Cancel decides (D9). */
  let replaceQuestion = $state.raw<{
    folder: ChosenFolder;
    answer: (isReplacing: boolean) => void;
  } | null>(null);

  onMount(async () => {
    if (isServerMode) {
      isSignedOut = await isVisitorSignedOut();
    }
  });

  /** Asks the server; without an answer the visitor counts as signed in, and Save says the rest. */
  async function isVisitorSignedOut(): Promise<boolean> {
    try {
      return (await authClient.currentUser()) === null;
    } catch {
      return false;
    }
  }

  async function startSession(): Promise<CoreSession> {
    const session = new CoreSession(startCoreWorker());
    await session.start(appVersion);
    return session;
  }

  async function create(toolText: ToolText) {
    if (isServerMode) {
      isSignedOut = await isVisitorSignedOut();
      if (isSignedOut) {
        await signInFirst(toolText);
        return;
      }
      await createIn("server_draft", toolText);
      return;
    }
    const place = placeForToolDiagram(new SavingPreferences(), storage.files.canChooseFolders);
    if (place !== "device") {
      await createIn(place, toolText);
      return;
    }
    // The folder window opens first, while the browser still counts the click.
    const folder = await chooseFolder();
    if (folder !== null) {
      await createIn(place, toolText, folder);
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
  async function chooseFolder(): Promise<ChosenFolder | null> {
    const handle = await storage.files.chooseFolder();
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
    place: NewDiagramPlace | "server_draft",
    toolText: ToolText,
    folder?: ChosenFolder,
  ) {
    const { diagramId, file } = await createDiagramFromText(toolText, {
      diagramName,
      format: formatOfPage(pageName),
      startSession,
      storage,
      place,
      folder,
      now: currentTimeIso,
    });
    if (file !== null) {
      handOff.put(diagramId, file);
    }
    await goto(resolve("/d/[id]", { id: diagramId }));
  }
</script>

<TextToDiagramPage
  {pageName}
  toolsHref={resolve("/tools")}
  {startSession}
  onCreate={create}
  initialText={handedOverText ?? keptText}
  needsSigningIn={isSignedOut}
/>
<ReplaceFileDialog
  isOpen={replaceQuestion !== null}
  fileName={replaceQuestion?.folder.fileName ?? ""}
  folderName={replaceQuestion?.folder.handle.name ?? ""}
  onReplace={() => replaceQuestion?.answer(true)}
  onCancel={() => replaceQuestion?.answer(false)}
/>
