<script lang="ts">
  // A diagram's own docs, opened on their own (DC-01.4): the diagram as it is saved where this build
  // keeps it. A sample diagram's docs are the design preview's.
  import FileUpIcon from "@lucide/svelte/icons/file-up";

  import { page } from "$app/state";

  import type { Diagram } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import {
    loadPreviewDocument,
    sampleDiagramName,
  } from "#lib/features/diagrams/sample-diagrams.ts";
  import { shortSessionStarter } from "#lib/features/diagrams/start-short-session.ts";
  import EditorStatePage from "#lib/features/shell/editor-state-page.svelte";
  import { docsMessages } from "#lib/i18n/docs-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { storageProblemOf } from "#lib/storage/storage-adapter.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";

  import DocsPage from "./docs-page.svelte";
  import { readSavedDocument } from "./read-saved-document.ts";

  const storage = useAppStorage();
  const place = useDiagramPlace();
  const handOff = useOpenedFileHandOff();
  const diagramId = $derived(page.params.id ?? "");

  async function readDocument(diagramId: string): Promise<Diagram> {
    const sampleName = sampleDiagramName(diagramId);
    if (sampleName !== undefined && loadPreviewDocument !== undefined) {
      const { previewDocument } = await loadPreviewDocument();
      return previewDocument({ id: diagramId, name: sampleName });
    }
    return readSavedDocument(() => storage.diagrams.load(diagramId));
  }

  const isMissing = (error: Error) => storageProblemOf(error) === "not_found";

  function describeProblem(error: Error): { title: string; text: string } {
    if (!isMissing(error)) {
      return { title: messages.editorStates.failedTitle, text: error.message };
    }
    return place.kind === "server"
      ? {
          title: messages.editorStates.notFoundOnServerTitle,
          text: messages.editorStates.notFoundOnServerText,
        }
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
  <DocsPage
    readDocument={() => readDocument(diagramId)}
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
{/key}
