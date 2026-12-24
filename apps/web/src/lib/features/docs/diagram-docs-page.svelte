<script lang="ts">
  // A diagram's own docs. Opened from the editor they show the diagram as it is there, with what is
  // not saved yet (DC-01.3); opened on their own, as it is saved where this build keeps it, and on a
  // server with every save after that (DC-01.4).
  // A sample diagram's docs are the design preview's.
  import FileUpIcon from "@lucide/svelte/icons/file-up";

  import { page } from "$app/state";

  import type { Diagram } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { isServerMode } from "#lib/app-info.ts";
  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import {
    loadPreviewDocument,
    sampleDiagramName,
  } from "#lib/features/diagrams/sample-diagrams.ts";
  import { shortSessionStarter } from "#lib/features/diagrams/start-short-session.ts";
  import { useEditorHost } from "#lib/features/shell/editor-host.svelte.ts";
  import EditorStatePage from "#lib/features/shell/editor-state-page.svelte";
  import { docsMessages } from "#lib/i18n/docs-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { SharingClient } from "#lib/server-api/sharing-client.ts";
  import { storageProblemOf } from "#lib/storage/storage-adapter.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";

  import DocsPage from "./docs-page.svelte";
  import FollowedDocs from "./followed-docs.svelte";
  import { readSavedDocument } from "./read-saved-document.ts";

  const storage = useAppStorage();
  const place = useDiagramPlace();
  const handOff = useOpenedFileHandOff();
  const host = useEditorHost();
  const diagramId = $derived(page.params.id ?? "");
  /** The diagram in the editor behind these docs. */
  const openDiagram = $derived(host.openDiagram?.diagramId === diagramId ? host.openDiagram : null);

  /** The server's diagrams, but for one that is open in the editor: that one is already here. */
  const isFollowed = $derived(
    isServerMode &&
      place.kind === "server" &&
      openDiagram === null &&
      sampleDiagramName(diagramId) === undefined,
  );
  const client = new SharingClient(messages.serverStorage);

  async function readDocument(diagramId: string): Promise<Diagram> {
    if (openDiagram !== null) {
      return openDiagram.readDocument();
    }
    const sampleName = sampleDiagramName(diagramId);
    if (sampleName !== undefined && loadPreviewDocument !== undefined) {
      const { previewDocument } = await loadPreviewDocument();
      return previewDocument({ id: diagramId, name: sampleName });
    }
    return readSavedDocument(() => storage.diagrams.load(diagramId));
  }

  const notOnServer = {
    title: messages.editorStates.notFoundOnServerTitle,
    text: messages.editorStates.notFoundOnServerText,
  };
  const isMissing = (error: Error) => storageProblemOf(error) === "not_found";

  function describeProblem(error: Error): { title: string; text: string } {
    if (!isMissing(error)) {
      return { title: messages.editorStates.failedTitle, text: error.message };
    }
    return place.kind === "server"
      ? notOnServer
      : { title: docsMessages.notInThisBrowser, text: docsMessages.notInThisBrowserText };
  }

  /** Open file (PG-09): the file's diagram opens in the editor, which has its docs. */
  async function openFile() {
    try {
      await openFileInEditor(await storage.files.chooseFile(), {
        handOff,
        place,
        startSession: shortSessionStarter(place),
      });
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }
</script>

{#key diagramId}
  {#if isFollowed}
    <FollowedDocs
      readDiagram={(entityTag) => client.readOwnDiagram(diagramId, entityTag)}
      docsAddress={place.docsPath(diagramId)}
      diagramAddress={place.diagramPath(diagramId)}
    >
      {#snippet unopened(opened)}
        <EditorStatePage
          problem={opened.kind === "opening"
            ? null
            : opened.kind === "not_shared"
              ? notOnServer
              : { title: messages.editorStates.failedTitle, text: opened.reason }}
        />
      {/snippet}
    </FollowedDocs>
  {:else}
    <DocsPage
      readDocument={() => readDocument(diagramId)}
      documentVersion={openDiagram?.documentVersion}
      docsAddress={place.docsPath(diagramId)}
      diagramAddress={place.diagramPath(diagramId)}
    >
      {#snippet unopened(error)}
        <EditorStatePage problem={error === null ? null : describeProblem(error)}>
          {#if error !== null && isMissing(error) && place.kind === "browser"}
            <Button onclick={openFile}>
              <FileUpIcon aria-hidden="true" />{messages.openFile}
            </Button>
          {/if}
        </EditorStatePage>
      {/snippet}
    </DocsPage>
  {/if}
{/key}
